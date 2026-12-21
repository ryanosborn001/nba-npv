# 07_team_totals.R: each team's players' NPV added up, for the Teams page.
# Team total = average over its possessions of the sum of the five players' ratings (offence parts on
# offence, defence parts on defence). NPV is not fitted to, or compared with, team net ratings.
team_totals <- function(C, R) {
  poss <- C[garbage == FALSE & start_type != "oreb"]
  o <- setNames(R$o_eff + R$o_poss, R$id); d <- setNames(R$d_eff + R$d_poss, R$id)
  sum5 <- function(M, v) rowSums(matrix(fcoalesce(v[as.vector(M)], 0), nrow(M)))
  poss[, pred_o := sum5(as.matrix(poss[, paste0("o", 1:5), with = FALSE]), o)]
  poss[, pred_d := sum5(as.matrix(poss[, paste0("d", 1:5), with = FALSE]), d)]
  tm_o <- poss[, .(pred_off = mean(pred_o)), by = .(tm = off)]
  tm_d <- poss[, .(pred_def = mean(pred_d)), by = .(tm = def)]
  T <- merge(tm_o, tm_d, by = "tm")[, pred := pred_off + pred_def]
  T[order(-pred)]
}
