# 16_recent.R: NPV over recent games (last 10 / 15 / 20), for the Players page's "Games" filter.
#   Each window refits the same four models (O-Eff, O-Poss, D-Eff, D-Poss) on only the chances since a
#   cut-off date: the date by which the median team has its last N games still to count. Every team's
#   games are in the same date range, so lineups and opponents line up as in the season model.
#   Each player starts from his season rating (the prior) and the window's lineup results move him from
#   there, at the cross-validated strength: the more he played in the window and the further his lineups
#   ran from what his season rating expects, the further he moves. Last season's chances are not added.
#   Small windows are noisy (10 games is about 650 possessions for a starter), so moves are modest.

RECENT_N <- c(10, 15, 20)
RECENT_MULT <- 0.25    # ridge strength vs cross-validated: light, so form shows (10 games moves a regular about +/-2 at most)

recent_cutoff <- function(games, n) {
  g <- games[completed == TRUE]
  long <- rbind(g[, .(tm = home, date)], g[, .(tm = away, date)])
  setorder(long, tm, -date)
  d <- long[, .(d = if (.N >= n) date[n] else min(date)), by = tm]$d
  sort(d)[ceiling(length(d) / 2)]
}

recent_npv <- function(games, C, E, box, R, prev = prev_ratings()) {
  fix <- list(eff = R[!is.na(eff_o_raw), .(id, o = eff_o_raw, d = eff_d_raw)],
              poss = R[!is.na(poss_o_raw), .(id, o = poss_o_raw, d = poss_d_raw)])
  first <- min(games[completed == TRUE]$date)
  cr <- poss_credits(E, C); F <- player_features(box, oncourt_poss(C), cr, E, C)
  out <- list()
  for (n in RECENT_N) {
    cut <- recent_cutoff(games, n)
    if (cut <= first) { log_msg(sprintf("Recent %d: whole season so far, skipped", n)); next }
    ids <- games[completed == TRUE & date >= cut]$game_id
    Rn <- tryCatch(build_npv(C[game_id %in% ids], E[game_id %in% ids], box[game_id %in% ids], prev = prev, PREV = NULL, F = F, fix = fix)$npv,
                   error = function(e) { warn_data(sprintf("Recent %d games: model failed (%s)", n, conditionMessage(e))); NULL })
    if (is.null(Rn)) next
    attr(Rn, "since") <- cut; attr(Rn, "n_games") <- length(ids)
    out[[as.character(n)]] <- Rn
    top <- Rn[poss >= 300][1:3]
    log_msg(sprintf("Recent %d: games since %s (%d games) | top: %s", n, format(cut), length(ids),
                    paste(sprintf("%s %+.1f", top$name, top$npv), collapse = ", ")))
  }
  out
}
