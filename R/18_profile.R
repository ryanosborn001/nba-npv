# 18_profile.R: the season stats on each player's page, whole season (garbage time included, like other stats sites).
# His own makes, attempts, assists, steals, blocks and turnovers come from the box scores; shot zones, assisted makes and what the
# two teams did while he was on court come from the play-by-play.

player_profile <- function(E, C, box, R) {
  pct <- function(a, b) fifelse(b > 0, round(100 * a / b, 1), NA_real_)
  B <- box[, lapply(.SD, sum, na.rm = TRUE), by = id, .SDcols = c("pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "ast", "stl", "blk", "tov")]

  # a missed heave is a team attempt, not the player's, in the official box score
  X <- E[(shot == TRUE | ft == TRUE | grepl("Turnover", type) | type == "Traveling") & !is.na(tm) & !(grepl("Heave", type) & !scoring)]
  X[, `:=`(two = shot & pts_att == 2, made = shot & scoring, zone = shot_zone(type, text, x, y, pts_att, ft),
           lost = !shot & !ft & !is.na(p1))]
  X[, rim := two & zone == "rim"]
  own <- X[shot == TRUE & !is.na(p1), .(rim_a = sum(rim), rim_m = sum(rim & made), mid_a = sum(two & !rim), mid_m = sum(two & !rim & made),
                                        m = sum(made), assisted = sum(made & !is.na(p2) & grepl("assists", text))), by = .(id = p1)]

  # shot quality: what an average player scores per 100 shots from the same zones; shot making: his points per 100 shots above that
  Z <- X[shot == TRUE & zone != "heave", .(id = p1, zone, pts = fifelse(scoring, as.numeric(pts_att), 0))]
  Z[, xp := mean(pts), by = zone]
  own <- merge(own, Z[!is.na(id), .(sq = round(100 * mean(xp), 1), sm = round(100 * mean(pts - xp), 1)), by = id], by = "id", all = TRUE)

  # his team's plays and makes, and the opponents' twos, while he's on court
  a <- paste0("a", 1:5); b <- paste0("b", 1:5); home <- X$tm == X$side_a
  on <- function(own_side, X, home) {
    L <- as.matrix(X[, a, with = FALSE]); M <- as.matrix(X[, b, with = FALSE])
    pick <- if (own_side) home else !home
    L[!pick, ] <- M[!pick, ]
    L
  }
  k <- X[, .(plays = shot + 0.44 * ft + lost, made = as.numeric(made), two = as.numeric(two))]
  OFF <- data.table(id = as.vector(on(TRUE, X, home)), plays = rep(k$plays, 5), made = rep(k$made, 5))[!is.na(id), .(tm_plays = sum(plays), tm_made = sum(made)), by = id]
  DEF <- data.table(id = as.vector(on(FALSE, X, home)), two = rep(k$two, 5))[!is.na(id), .(opp_two = sum(two)), by = id]
  # rebounds he could have had: every rebound a player took at that end while he was on court
  Y <- E[type %in% c("Offensive Rebound", "Defensive Rebound") & !is.na(p1) & !is.na(tm)]
  hy <- Y$tm == Y$side_a; o <- Y$type == "Offensive Rebound"
  mine <- as.vector(on(TRUE, Y, hy)); theirs <- as.vector(on(FALSE, Y, hy))
  # an offensive rebound is a chance at the offensive end for his team and at the defensive end for the other
  RB <- data.table(id = c(mine, theirs), off = c(rep(o, 5), rep(!o, 5)))[!is.na(id), .(orb_ch = sum(off), drb_ch = sum(!off)), by = id]
  # possessions: a chance that starts with an offensive rebound carries on the same possession
  P <- C[start_type != "oreb"]
  cnt <- function(p) data.table(id = unlist(P[, paste0(p, 1:5), with = FALSE], use.names = FALSE))[!is.na(id), .N, by = id]
  B <- Reduce(function(x, y) merge(x, y, by = "id", all.x = TRUE), list(B, own, OFF, DEF, RB, setnames(cnt("o"), "N", "o_poss"), setnames(cnt("d"), "N", "d_poss")))
  for (n in setdiff(names(B), c("id", "sq", "sm"))) set(B, which(is.na(B[[n]])), n, 0)

  # stops: steals, blocks the defence recovered (the next rebound was his team's) and offensive fouls drawn, per 100 opponent possessions.
  # ESPN has only named who drew an offensive foul from 2005-06 to 2016-17; in other seasons they're left out
  W <- E[, .(game_id, ord, type, text, p2, scoring, shot, ft)]; setorder(W, game_id, ord)
  W[, last_shot := nafill(fifelse(shot | (ft & !grepl("Technical", type)), ord, NA_integer_), "locf"), by = game_id]
  rb <- unique(W[grepl("Rebound", type) & !is.na(last_shot), .(game_id, ord = last_shot, def = grepl("Defensive", type))], by = c("game_id", "ord"))
  bk <- W[shot == TRUE & !scoring & !is.na(p2) & grepl("block", text, ignore.case = TRUE), .(game_id, ord, id = p2)]; bk[, rec := rb[bk, on = c("game_id", "ord"), def]]
  of <- W[grepl("Offensive Foul|Offensive Charge", type, ignore.case = TRUE) & !grepl("Turnover", type)]; named <- nrow(of) > 0 && mean(!is.na(of$p2)) > 0.95
  hit <- function(ids) { n <- table(ids); v <- as.numeric(n[B$id]); v[is.na(v)] <- 0; v }
  B[, `:=`(blkr_n = hit(bk[rec == TRUE, id]), offd_n = if (named) hit(of$p2) else 0)]
  per <- function(v) fifelse(B$d_poss > 0, 100 * v / B$d_poss, NA_real_); lg <- function(v) 100 * sum(v) / sum(B$d_poss)

  B[, uses := fga + 0.44 * fta + tov]
  out <- B[, .(id, ts = pct(pts, 2 * (fga + 0.44 * fta)), sm, rim_pct = pct(rim_m, rim_a), mid_pct = pct(mid_m, mid_a), fg3 = pct(fg3m, fg3a), ft = pct(ftm, fta),
                sq, rim_rate = pct(rim_a, rim_a + mid_a + fg3a), mid_rate = pct(mid_a, rim_a + mid_a + fg3a), tpar = pct(fg3a, rim_a + mid_a + fg3a), ftr = pct(fta, fga),
                unast = pct(m - assisted, m), usg = pct(uses, tm_plays), ast = pct(ast, tm_made - fgm), tov = pct(tov, uses), orb = pct(oreb, orb_ch), drb = pct(dreb, drb_ch),
                stl = pct(stl, d_poss), blk = pct(blk, opp_two))]
  s <- B$stl + B$blkr_n + B$offd_n; f <- B$stl + B$offd_n
  out[, `:=`(stop = round(per(s), 1), rstop = round(per(s) - lg(s), 1), blkr = round(per(B$blkr_n), 1))]
  if (named) out[, `:=`(offd = round(per(B$offd_n), 1), rftov = round(per(f) - lg(f), 1))]

  # percentile among players at his position (guard, forward or centre, R/19_positions.R) with 500+ possessions. A shooting number also needs enough
  # attempts: one a game his team's season so far for each kind of shot, half that for free throws, three a game for the overall ones.
  g <- max(R$games)
  need <- list(ts = B$fga >= 3 * g, sm = B$fga >= 3 * g, sq = B$fga >= 3 * g, rim_rate = B$fga >= 3 * g, mid_rate = B$fga >= 3 * g, tpar = B$fga >= 3 * g, ftr = B$fga >= 3 * g,
               rim_pct = B$rim_a >= g, mid_pct = B$mid_a >= g, fg3 = B$fg3a >= g, ft = B$fta >= g / 2, unast = B$m >= g)
  pos <- box[!is.na(pos), .(pos = pos[1]), by = id]
  po <- pos$pos[match(out$id, pos$id)]; big <- R$poss[match(out$id, R$id)] >= 500
  PC <- lapply(setNames(nm = setdiff(names(out), "id")), function(k) {
    v <- if (k == "tov") -out[[k]] else out[[k]]   # fewer turnovers is better
    ok <- !is.na(v) & !is.na(po) & big %in% TRUE & (if (is.null(need[[k]])) TRUE else need[[k]])
    r <- rep(NA_integer_, length(v))
    for (q in unique(po[ok])) { w <- which(ok & po == q); if (length(w) >= 10) r[w] <- as.integer(pmin(99, pmax(1, round(100 * (frank(v[w]) - 0.5) / length(w))))) }
    r
  })
  setattr(out, "pc", data.table(id = out$id, as.data.table(PC)))
  out
}
