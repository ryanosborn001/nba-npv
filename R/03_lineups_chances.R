# 03_lineups_chances.R: who was on court for every play, and the game split into chances.
#
# Lineups: ESPN gives starters (box score) and substitutions ("A enters the game for B").
# Players on court at the start of periods 2+ are not listed, so they are inferred:
# anyone who acts in the period (or is subbed out) before being subbed in was on court at
# the start; any gap is filled from the previous period's closing five.
#
# Chances (SPEC.md): a chance starts on any change of possession or an offensive rebound and
# ends on a made shot (after any and-one / last free throw), a defensive rebound, a turnover
# or the end of a period. Technical free throws belong to no chance.

NON_ACTION <- c("Substitution", "Full Timeout", "Timeout", "Short Timeout", "End Period", "End Game",
                "Challenge", "Coach's Challenge (Overturned)", "Coach's Challenge (Supported)",
                "Ref-Initiated Review (Overturned)", "Ref-Initiated Review (Supported)")
BENCH_OK <- function(type) grepl("Technical|Ejection|Delay", type)   # bench players can get these

lineups_for_game <- function(ev, box) {
  team_of <- setNames(box$tm, box$id)
  teams <- unique(box$tm)
  n <- nrow(ev)
  type <- ev$type; p1 <- ev$p1; p2 <- ev$p2; p3 <- ev$p3; period <- ev$period
  is_sub <- type == "Substitution"
  bench_ok <- BENCH_OK(type)
  # evidence per player: +i = on court at play i (acts, or is subbed out); -i = subbed in at play i (off before it)
  evid <- rbindlist(list(
    data.table(id = p1[!is_sub & !bench_ok], i = which(!is_sub & !bench_ok)),
    data.table(id = p2[!is_sub & !bench_ok], i = which(!is_sub & !bench_ok)),
    data.table(id = p3[!is_sub & !bench_ok], i = which(!is_sub & !bench_ok)),
    data.table(id = p2[is_sub], i = which(is_sub)),
    data.table(id = p1[is_sub], i = -which(is_sub))))[!is.na(id)]
  evid[, tm := team_of[id]]
  evid <- evid[!is.na(tm)][order(abs(i))]
  E <- split(evid$i, evid$id)
  # how soon after play i (same period) is p next seen on court? Inf if next seen being subbed in, or never
  pend <- tapply(seq_len(n), period, max)
  next_on <- function(p, i) {
    e <- E[[p]]; if (is.null(e)) return(Inf)
    e <- e[abs(e) > i & abs(e) <= pend[as.character(period[i])]]
    if (!length(e) || e[1] < 0) Inf else e[1]
  }
  on <- lapply(teams, function(x) box[box$tm == x & box$starter == TRUE, id]); names(on) <- teams
  issues <- character()
  fix <- function(tm, i, must = character()) {
    cur <- unique(on[[tm]])
    for (p in must) if (!(p %in% cur)) {
      if (length(cur) >= 5) {
        cand <- setdiff(cur, must)
        drop <- cand[which.max(vapply(cand, next_on, 0, i = i))]
        cur <- setdiff(cur, drop)
      }
      cur <- c(cur, p)
    }
    while (length(cur) < 5) {
      cand <- setdiff(box[box$tm == tm, id], cur)
      if (!length(cand)) break
      cur <- c(cur, cand[which.min(vapply(cand, next_on, 0, i = i))])
    }
    if (length(cur) > 5) {
      cand <- setdiff(cur, must)
      cur <- setdiff(cur, cand[order(-vapply(cand, next_on, 0, i = i))][seq_len(length(cur) - 5)])
    }
    cur
  }
  L <- matrix(NA_character_, n, 10)
  prev_end <- on
  for (pd in sort(unique(period))) {
    idx <- which(period == pd)
    if (pd > 1) for (tm in teams) {
      seen <- character(); entered <- character()
      for (i in idx) {
        if (is_sub[i]) {
          if (!is.na(p2[i]) && identical(unname(team_of[p2[i]]), tm) && !(p2[i] %in% c(entered, seen))) seen <- c(seen, p2[i])
          if (!is.na(p1[i]) && identical(unname(team_of[p1[i]]), tm)) entered <- c(entered, p1[i])
        } else if (!bench_ok[i]) {
          for (p in c(p1[i], p2[i], p3[i]))
            if (!is.na(p) && identical(unname(team_of[p]), tm) && !(p %in% c(entered, seen))) seen <- c(seen, p)
        }
        if (length(seen) >= 5) break
      }
      st <- head(seen, 5)
      if (length(st) < 5) st <- c(st, head(setdiff(prev_end[[tm]], c(st, entered)), 5 - length(st)))
      on[[tm]] <- st
      if (length(st) < 5) on[[tm]] <- fix(tm, idx[1])
    }
    for (i in idx) {
      # anyone acting must be on court
      if (!is_sub[i] && !bench_ok[i]) for (p in c(p1[i], p2[i], p3[i])) {
        tm <- unname(team_of[p])
        if (!is.na(p) && !is.na(tm) && !(p %in% on[[tm]])) {
          on[[tm]] <- fix(tm, i, must = p)
          issues <- c(issues, sprintf("P%d play %d: %s acted while off court", pd, i, p))
        }
      }
      L[i, ] <- c(on[[teams[1]]][1:5], on[[teams[2]]][1:5])
      if (is_sub[i] && !is.na(p1[i]) && !is.na(p2[i])) {
        tm <- unname(team_of[p1[i]])
        if (is.na(tm)) next
        if (p2[i] %in% on[[tm]] && !(p1[i] %in% on[[tm]])) on[[tm]][on[[tm]] == p2[i]] <- p1[i]
        else {
          issues <- c(issues, sprintf("P%d play %d: inconsistent sub", pd, i))
          on[[tm]] <- fix(tm, i, must = p1[i])
          if (p2[i] %in% on[[tm]]) { on[[tm]] <- setdiff(on[[tm]], p2[i]); on[[tm]] <- fix(tm, i, must = p1[i]) }
        }
      }
    }
    prev_end <- on
  }
  list(L = L, teams = teams, issues = issues)
}

# seconds each player was on court, from the rebuilt lineups
minutes_from_lineups <- function(ev, L) {
  dt <- diff(c(ev$t, NA)); dt[is.na(dt) | dt < 0] <- 0
  data.table(id = as.vector(L), secs = rep(dt, 10))[!is.na(id), .(secs = sum(secs)), by = id]
}

chances_for_game <- function(ev, teams) {
  other <- function(tm) ifelse(tm == teams[1], teams[2], teams[1])
  n <- nrow(ev)
  is_tech <- ev$ft & grepl("Technical", ev$type)
  is_dreb <- grepl("Defensive Rebound", ev$type)
  is_oreb <- grepl("Offensive Rebound", ev$type)
  is_tov  <- grepl("Turnover", ev$type) | ev$type == "Traveling"
  ftk <- regmatches(ev$type, regexpr("[0-9]+ of [0-9]+", ev$type))
  ft_k <- ft_n <- rep(NA_integer_, n)
  has <- regexpr("[0-9]+ of [0-9]+", ev$type) > 0
  if (any(has)) { kk <- do.call(rbind, strsplit(ftk, " of ")); ft_k[has] <- as.integer(kk[, 1]); ft_n[has] <- as.integer(kk[, 2]) }
  ft_last <- ev$ft & (is.na(ft_n) | ft_k == ft_n)
  flag_ft <- ev$ft & grepl("Flagrant|Clear Path", ev$type)
  # offence for each action play
  off <- rep(NA_character_, n)
  act <- (ev$shot | (ev$ft & !is_tech) | is_tov | is_oreb) & !is.na(ev$tm)
  off[act] <- ev$tm[act]
  off[is_dreb & !is.na(ev$tm)] <- other(ev$tm[is_dreb & !is.na(ev$tm)])
  # dead-ball team "offensive rebound" between free throws: not a real rebound
  prev_ft_nonlast <- c(FALSE, (ev$ft & !ft_last & !is_tech)[-n])
  dead <- is_oreb & is.na(ev$p1) & prev_ft_nonlast
  off[dead] <- NA
  is_oreb <- is_oreb & !dead
  period_end <- ev$type %in% c("End Period", "End Game")
  acts <- which(!is.na(off) | period_end)

  chance <- rep(NA_integer_, n)
  S <- list(); cur_off <- NA_character_; cur_start <- NA_integer_; start_type <- "period_start"; k <- 0L
  close_at <- function(i, end_type, next_type) {
    if (!is.na(cur_off)) { k <<- k + 1L; S[[k]] <<- list(off = cur_off, start = cur_start, end = i, start_type = start_type, end_type = end_type) }
    cur_off <<- NA_character_; start_type <<- next_type
  }
  for (j in seq_along(acts)) {
    i <- acts[j]
    if (period_end[i]) { close_at(i, "period_end", "period_start"); next }
    if (!is.na(cur_off) && off[i] != cur_off) close_at(i - 1L, "unrecorded", "unknown")
    if (is.na(cur_off)) { cur_off <- off[i]; cur_start <- i }
    chance[i] <- k + 1L
    nx <- if (j < length(acts)) acts[j + 1] else NA
    if (ev$shot[i] && ev$scoring[i]) {
      and_one <- !is.na(nx) && ev$ft[nx] && identical(ev$tm[nx], ev$tm[i]) && ev$t[nx] == ev$t[i]
      if (!and_one) close_at(i, "make", "after_make")
    } else if (ev$ft[i] && ft_last[i] && ev$scoring[i] && !flag_ft[i]) {
      close_at(i, "make", "after_make")
    } else if (is_dreb[i]) {
      close_at(i, "miss_dreb", if (is.na(ev$p1[i])) "dreb_team" else "dreb")
    } else if (is_oreb[i]) {
      close_at(i, "miss_oreb", "oreb")
    } else if (is_tov[i]) {
      live <- !is.na(ev$p2[i]) && grepl("steal", ev$text[i], ignore.case = TRUE)
      close_at(i, if (live) "tov_live" else "tov_dead", if (live) "after_steal" else "after_tov")
    }
  }
  if (!is.na(cur_off)) close_at(n, "game_end", "")
  C <- rbindlist(S)
  C[, chance := .I]
  # points: every non-technical score by the offence inside the chance window
  pts <- vapply(seq_len(nrow(C)), function(r) {
    w <- C$start[r]:C$end[r]
    sum(ev$value[w][ev$scoring[w] & !is_tech[w] & ev$tm[w] %in% C$off[r]])
  }, 0)
  C[, pts := pts]
  list(chances = C, event_chance = chance,
       tech_pts = ev[is_tech & scoring == TRUE, .(pts = sum(value)), by = tm])
}
