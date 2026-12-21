# 07_team_check.R: do each team's players add up to its real net rating?
# Predicted team rating = average over its possessions of the sum of the five players' ratings
# (offence parts on offence, defence parts on defence). Actual = points per 100 possessions,
# for minus against, non-garbage chances only.
team_check <- function(C, R) {
  C <- C[garbage == FALSE]
  poss <- C[start_type != "oreb"]
  o <- setNames(R$o_eff + R$o_poss, R$id); d <- setNames(R$d_eff + R$d_poss, R$id)
  sum5 <- function(M, v) rowSums(matrix(fcoalesce(v[as.vector(M)], 0), nrow(M)))
  poss[, pred_o := sum5(as.matrix(poss[, paste0("o", 1:5), with = FALSE]), o)]
  poss[, pred_d := sum5(as.matrix(poss[, paste0("d", 1:5), with = FALSE]), d)]
  tm_o <- poss[, .(pred_off = mean(pred_o), n_off = .N), by = .(tm = off)]
  tm_d <- poss[, .(pred_def = mean(pred_d), n_def = .N), by = .(tm = def)]
  pf <- C[, .(pts_for = sum(pts)), by = .(tm = off)]; pa <- C[, .(pts_against = sum(pts)), by = .(tm = def)]
  T <- Reduce(function(a, b) merge(a, b, by = "tm"), list(tm_o, tm_d, pf, pa))
  T[, net := 100 * (pts_for / n_off - pts_against / n_def)]
  T[, pred := pred_off + pred_def][, gap := net - pred]
  T[order(-net)]
}
