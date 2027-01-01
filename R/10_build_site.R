# 10_build_site.R: writes the Season pages into docs/season/ (GitHub Pages serves docs/).
# Site source lives in site/ (index.html, styles.css, app.js); this step copies it and writes
# docs/season/data.js with every number the pages show.

FULL_SITE <- "data/full-site"   # not in git: a private copy of the full site (Home, Compare, Contracts, Standings, Teams), rebuilt every night

build_site <- function(R, credits, box, games, CV = NULL, OWN = NULL, OC = NULL, WN = NULL, RC = NULL, PF = NULL, EL = NULL, TP = NULL) {
  site <- CFG$paths$site_dir
  dir.create(site, showWarnings = FALSE, recursive = TRUE)
  for (f in list.files("site")) file.copy(file.path("site", f), file.path(site, f), overwrite = TRUE)
  # version-stamp the page's files so browsers fetch the new ones after every update instead of a cached copy
  v <- format(Sys.time(), "%Y%m%d%H%M%S")
  idx <- readLines(file.path(site, "index.html"))
  idx <- gsub('(href|src)="(styles\\.css|data\\.js|heads\\.js|onoff/home\\.js|home\\.js|app\\.js)"', sprintf('\\1="\\2?v=%s"', v), idx)
  writeLines(idx, file.path(site, "index.html"))
  M <- attr(R, "meta")
  r1 <- function(x) round(x, 2)

  # event breakdown per 100 possessions (before centring), by part and kind
  P <- R[, .(id, off_poss, def_poss)]
  K <- credits[, .(credit = sum(credit)), by = .(id, part, kind)]
  K <- merge(K, P, by = "id")
  K[, per100 := 100 * credit / ifelse(part == "O", off_poss, def_poss)]
  K <- K[is.finite(per100)]
  brk <- split(K[, .(k = paste0(part, ":", kind), v = r1(per100))], K$id)

  # season box averages
  B <- box[, .(g = .N, min = sum(min, na.rm = TRUE), pts = sum(pts), reb = sum(oreb + dreb), ast = sum(ast),
               stl = sum(stl), blk = sum(blk), tov = sum(tov), oreb = sum(oreb), dreb = sum(dreb),
               pos = na.omit(pos)[1]), by = id]

  # trend from daily snapshots
  snaps <- list.files("data/snapshots", full.names = TRUE)
  trend <- if (length(snaps)) rbindlist(lapply(snaps, fread, colClasses = list(character = "id")))[, .(id, date = as.character(date), npv = r1(npv))] else NULL

  players <- lapply(seq_len(nrow(R)), function(i) {
    r <- R[i]; b <- B[id == r$id]
    out <- list(id = r$id, name = r$name, tm = r$tm, g = r$games, poss = round(r$poss), ppg = r1(r$poss_pg),
                oe = r1(r$o_eff), op = r1(r$o_poss), de = r1(r$d_eff), dp = r1(r$d_poss), npv = r1(r$npv),
                oe_g = r1(r$o_eff_pg), op_g = r1(r$o_poss_pg), de_g = r1(r$d_eff_pg), dp_g = r1(r$d_poss_pg), npv_g = r1(r$npv_pg),
                rep = r1(r$npv_repl), rep_g = r1(r$npv_repl_pg))
    if (!is.null(r$played_tm) && r$played_tm != r$tm) out$pt <- r$played_tm   # traded: the team these stats are from (R/20_rosters.R)
    if (nrow(b) && !is.na(b$pos)) out$pos <- b$pos          # G, F or C (R/19_positions.R)
    if (nrow(b)) out$box <- lapply(b[, .(g, min, pts, reb, oreb, dreb, ast, stl, blk, tov)], function(x) round(x / b$g, 1))
    if (nrow(b) && isTRUE(b$tov > 0)) out$box$atr <- round(b$ast / b$tov, 2)   # for the Query page
    if (!is.null(PF)) { pf <- PF[id == r$id]; if (nrow(pf)) out$st <- as.list(pf[, -"id"])
      pc <- attr(PF, "pc")[id == r$id]; if (nrow(pc) && any(!is.na(pc[, -"id"]))) out$pc <- as.list(pc[, -"id"]) }   # season stats (R/18_profile.R)
    if (!is.null(EL)) { el <- EL[id == r$id]; if (nrow(el)) out$el <- lapply(setNames(names(ELEMENTS), names(ELEMENTS)), function(k) r1(unlist(el[, paste0(k, "_", ELEMENTS[[k]]), with = FALSE], use.names = FALSE))) }   # R/22_elements.R
    if (!is.null(CV)) { kc <- CV[id == r$id]
      if (nrow(kc)) {
        out$yr <- if (isTRUE(kc$exp <= 1)) 1L else if (isTRUE(kc$exp == 2)) 2L else NULL
        if (!is.na(kc$salary)) { out$sal <- round(kc$salary); out$sur <- round(kc$surplus) }
        if (!is.na(kc$years_left)) out$yl <- kc$years_left
        if (!is.null(kc$future) && !is.na(kc$future) && nzchar(kc$future)) out$fut <- kc$future
        out$val <- round(kc$value); out$war <- r1(kc$war)
      } }
    if (!is.null(OWN)) { ow <- OWN[id == r$id]; if (nrow(ow)) out$own <- lapply(ow[, -"id"], function(x) round(x, 2)) }
    if (!is.null(OC)) { oc <- OC[id == r$id]; if (nrow(oc)) out$oc <- setNames(lapply(seq_len(nrow(oc)), function(j) round(c(oc$off[j], oc$def[j]), 2)), oc$stat) }
    k <- brk[[r$id]]; if (!is.null(k)) out$brk <- setNames(as.list(k$v), k$k)
    if (!is.null(trend)) { t <- trend[id == r$id]; if (nrow(t) > 1) out$trend <- list(d = t$date, v = t$npv) }
    out
  })
  T <- M$team
  teams <- lapply(seq_len(nrow(T)), function(i) {
    t <- T[i]; tt <- TEAMS[tm == t$tm]
    list(tm = t$tm, city = tt$city, name = tt$name, conf = tt$conf, color = tt$color,
         pred = r1(t$pred), off = r1(t$pred_off), def = r1(t$pred_def))
  })
  meta <- list(updated = format(Sys.time(), "%d %b %Y, %H:%M", tz = CFG$timezone), season = CFG$season_label,
               through = format(max(games[completed == TRUE]$date), "%d %b %Y"),
               games = length(unique(credits$game_id)), replacement = r1(M$replacement), prev_weight = M$prev_weight,
               values = lapply(M$values$V, r1), swing = r1(M$values$swing), home = r1(M$fit$home),
               contract = if (!is.null(CV)) lapply(attr(CV, "meta"), function(x) round(x, 2)),
               warnings = I(grep("^Points:", RUN$warnings, value = TRUE, invert = TRUE)))   # I(): stays a list even with one entry
  # recent-game windows: per player [games, possessions, poss per game, O-Eff, O-Poss, D-Eff, D-Poss, NPV]
  recent <- if (length(RC)) lapply(RC, function(X) {
    X <- X[games > 0]
    list(since = format(attr(X, "since")), games = attr(X, "n_games"),
         p = setNames(lapply(seq_len(nrow(X)), function(i) c(X$games[i], round(X$poss[i]), r1(X$poss_pg[i]),
               r1(X$o_eff[i]), r1(X$o_poss[i]), r1(X$d_eff[i]), r1(X$d_poss[i]), r1(X$npv[i]))), X$id))
  })
  to_js <- function(x) paste0("window.NPV = ", toJSON(x, auto_unbox = TRUE, null = "null", na = "null", digits = NA), ";\n")
  # everything, for the stored full site on this computer (see keep_full_site)
  dir.create(FULL_SITE, showWarnings = FALSE, recursive = TRUE)
  writeLines(to_js(list(meta = meta, players = players, teams = teams, wins = wins_site_data(WN), recent = recent)), file.path(FULL_SITE, "data.js"))
  # the public site only gets what its pages show
  show <- c("id", "name", "tm", "pt", "g", "poss", "ppg", "oe", "op", "de", "dp", "npv", "pos", "yr", "sal", "val", "sur", "box", "st", "pc", "el")
  slim <- lapply(players, function(p) c(p[intersect(show, names(p))], if (!is.null(TP$wins[[p$id]])) list(wa = TP$wins[[p$id]])))   # wins added: R/23_teams.R
  writeLines(to_js(list(meta = meta[setdiff(names(meta), c("contract", "values", "swing", "home"))], players = slim,
                        teams = lapply(teams, function(t) c(t[c("tm", "city", "name", "conf", "color")], TP$teams[[t$tm]])))), file.path(site, "data.js"))
  log_msg(sprintf("Dashboard: wrote %s/ (%d players, %d teams)", site, length(players), length(teams)))
}

# the full site from archive/full-site with today's numbers: open data/full-site/index.html to use it
keep_full_site <- function() {
  file.copy(list.files("archive/full-site", full.names = TRUE), FULL_SITE, overwrite = TRUE)
  file.copy(file.path(CFG$paths$site_dir, "onoff"), FULL_SITE, recursive = TRUE, overwrite = TRUE)
  invisible()
}

# win projections for the full site: standings, seed odds, daily trend, each team's wins-added equation and players
wins_site_data <- function(WN) {
  if (is.null(WN)) return(NULL)
  r1 <- function(x, d = 2) round(x, d)
  sim <- WN$sim; tms <- WN$teams; wa <- WN$wa; pr <- WN$params
  tm <- merge(sim$proj, tms[, .(tm, g, off = team_off, def = team_def, net = team_net, npv_net = rapm_net, res_net, pt_diff)], by = "tm")
  tm[, conf_rank := frank(-proj_w, ties.method = "first"), by = conf]
  teams <- tm[, .(tm, conf, div, g, w, l, rem = remaining, proj_w = r1(proj_w, 1), proj_l = r1(82 - proj_w, 1), lo = lo80, hi = hi80,
                  conf_rank, p_top6 = r1(p_top6, 3), p_playin = r1(p_playin, 3), p_out = r1(p_miss, 3), p_playoffs = r1(p_playoffs, 3),
                  p_seed1 = r1(p_seed1, 3), p_best = r1(p_best, 3), net_pg = r1(pt_diff / g, 1),
                  off = r1(off), def = r1(def), net = r1(net), npv_net = r1(npv_net), res_net = r1(res_net))]
  seeds <- lapply(split(sim$seed_grid, by = "tm", keep.by = FALSE), function(x) r1(unlist(x), 3))
  snaps <- rbindlist(lapply(list.files(file.path("data", "wins", "snapshots"), pattern = "\\.csv$", full.names = TRUE), fread), fill = TRUE)
  setorder(snaps, tm, date)
  trend <- lapply(split(snaps, by = "tm", keep.by = FALSE), function(x) list(d = as.character(x$date), y = r1(x$proj_w, 1), lo = x$lo80, hi = x$hi80))
  eq <- wa$equation
  equation <- lapply(split(eq, by = "tm"), function(x) {
    out <- list()
    for (i in seq_len(nrow(x))) out[[x$frame[i]]][[x$base_type[i]]] <-
      list(base = r1(x$base[i]), players = r1(x$players[i]), other = r1(x$other[i]), target = r1(x$target[i]))
    out
  })
  p <- copy(wa$players)
  fmt_day <- function(d) sprintf("%d %s", as.integer(format(as.Date(d), "%d")), format(as.Date(d), "%b"))
  p[, status_lbl := fcase(status %in% c("Out", "Out for season"), "Out", status == "Day-to-day", "Day-to-day", default = "Available")]
  p[, back := fifelse(status == "Out for season", "Season", fifelse(status == "Out" & !is.na(avail_from), fmt_day(avail_from), NA_character_))]
  wcols <- grep("^w[od]_(todate|rest|full)_(avg|rep)$", names(p), value = TRUE)
  p[, (wcols) := lapply(.SD, r1), .SDcols = wcols]
  pl <- p[, c(list(id = espn_id, player = player, tm = tm, off = r1(off), def = r1(def), share = r1(fifelse(is.na(role), 0, role), 3),
                   gp = fifelse(is.na(gp), 0L, as.integer(gp)), status = status_lbl, back = back, injury = injury, rated = rating_basis == "NPV"), .SD), .SDcols = wcols]
  # the game-model weights at today's games played (interpolated as in the simulation)
  bc <- as.data.table(pr$by_cutoff); gp <- mean(tm$g)
  ab <- c(a = approx(bc$n_games, bc$a, gp, rule = 2)$y, b = approx(bc$n_games, bc$b, gp, rule = 2)$y)
  list(sims = sim$n_sims, games_left = nrow(sim$games), date = as.character(sim$date),
       params = list(a = r1(ab[["a"]]), b = r1(ab[["b"]]), hca = r1(pr$hca), b2b = r1(pr$b2b), sigma = r1(pr$sigma, 1), ppw = r1(pr$points_per_win, 1),
                     rep_off = r1(wa$replacement$off), rep_def = r1(wa$replacement$def)),
       teams = teams, seeds = seeds, trend = trend, equation = equation, players = split(pl, by = "tm", keep.by = FALSE))
}
