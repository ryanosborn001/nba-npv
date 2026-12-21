# 09_checks.R: data checks. A failure stops the run (nothing is rebuilt or published);
# small known ESPN gaps are logged as warnings instead.

run_checks_stage1 <- function(S) {
  k <- S$checks
  C <- S$chances
  fails <- character()
  # 1. points: rebuilt from play-by-play vs the box score (ESPN occasionally drops a play)
  gap_games <- k[pts_gap > 0]
  if (any(k$pts_gap > 6)) fails <- c(fails, sprintf("points off by more than 6 in %d game(s)", sum(k$pts_gap > 6)))
  if (nrow(gap_games)) warn_data(sprintf("Points: %d game(s) differ slightly from the box score (ESPN play-by-play gaps): %s",
                                         nrow(gap_games), paste(gap_games$game_id, collapse = ", ")))
  # 2. exactly five different players per side on every play
  if (any(k$bad_lineup_rows > 0)) fails <- c(fails, sprintf("%d game(s) have plays without 5 players per side", sum(k$bad_lineup_rows > 0)))
  # 3. minutes from rebuilt lineups vs the box score (box minutes are rounded)
  big <- k[max_min_gap > 8]
  if (nrow(big)) fails <- c(fails, sprintf("%d game(s) have a player's minutes off by more than 8", nrow(big)))
  # 4. every chance ends once, and the two teams' possessions are close
  poss <- C[, .(poss = sum(start_type != "oreb")), by = .(game_id, off)][, .(d = abs(diff(poss))), by = game_id]
  if (any(poss$d > 8)) fails <- c(fails, sprintf("%d game(s) have possessions more than 8 apart", sum(poss$d > 8)))
  dup <- C[, .N, by = .(game_id, chance)][N > 1]
  if (nrow(dup)) fails <- c(fails, "duplicate chance numbers")
  if (length(fails)) stop("Checks failed: ", paste(fails, collapse = "; "))
  log_msg(sprintf(paste("Checks: all passed (%d games; points match the box score in %d; 5 per side on every play;",
                        "minutes within 1 of the box score in %.1f%% of player-games; possessions within 2 in %.0f%% of games)"),
                  nrow(k), sum(k$pts_gap == 0), 100 * S$min_within1, 100 * mean(poss$d <= 2)))
  invisible(TRUE)
}
