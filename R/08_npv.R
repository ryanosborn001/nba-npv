# 08_npv.R: put the four parts together.
#   NPV (per 100 possessions vs a league-average player) = O-Eff + O-Poss + D-Eff + D-Poss
#   All four parts come from lineup (on/off) ridge regressions with role-and-box priors (06_eff.R),
#   strength chosen by cross-validation, then calibrated to true points on held-out games. The event credits (05_poss.R) feed the Poss priors and the
#   profile breakdown. Per game: rate x possessions per game / 100. Replacement level: average of this
#   season's sub-400-possession players; "over replacement" per game = (NPV - replacement) x poss per game / 100.

REPL_POSS <- 400

# Last season's lineup ratings, used in this season's priors. Built once from last season's play-by-play
# (data/cache/chances_prev.rds etc., made by scripts/fetch_prev_season.R) and kept in prev_ratings.rds.
prev_ratings <- function() {
  f <- file.path(CFG$paths$cache_dir, "prev_ratings.rds")
  if (file.exists(f)) return(readRDS(f))
  src <- file.path(CFG$paths$cache_dir, c("chances_prev.rds", "events_prev.rds", "box_prev.rds"))
  if (!all(file.exists(src))) { warn_data("No last-season data: priors use this season only"); return(NULL) }
  Cp <- readRDS(src[1]); Ep <- readRDS(src[2]); bp <- readRDS(src[3])
  log_msg(sprintf("Last season: building lineup ratings from %d chances", nrow(Cp)))
  crp <- poss_credits(Ep, Cp); Pp <- oncourt_poss(Cp)
  EF <- eff_table(Cp, Ep, bp, Pp, attr(crp, "values")$Esc, crp)
  PM <- poss_model(Cp, Ep, crp, bp, Pp)
  n <- Pp[, .(id, n = (fcoalesce(as.numeric(off_poss), 0) + fcoalesce(as.numeric(def_poss), 0)) / 2)]
  out <- list(eff  = merge(EF[, .(id, o_raw = eff_o_raw, d_raw = eff_d_raw)], n, by = "id"),
              poss = merge(PM[, .(id, o_raw = poss_o_raw, d_raw = poss_d_raw)], n, by = "id"))
  saveRDS(out, f)
  out
}

build_npv <- function(C, E, box, prev = prev_ratings()) {
  cr <- poss_credits(E, C)
  P <- oncourt_poss(C)
  X <- poss_table(cr, P, box)[, !c("o_poss", "d_poss", "o_poss_pg", "d_poss_pg")]
  Esc <- attr(cr, "values")$Esc
  PM <- poss_model(C, E, cr, box, P, prev = prev$poss)
  EF <- eff_table(C, E, box, P, Esc, cr, prev = prev$eff)
  R <- merge(merge(X, PM, by = "id", all.x = TRUE), EF, by = "id", all.x = TRUE)
  for (k in c("o_eff", "o_poss", "d_eff", "d_poss")) set(R, which(is.na(R[[k]])), k, 0)
  # No stretch toward team net ratings: each model is already calibrated to true points on games it hadn't
  # seen (06_eff.R). The team check is reported as a diagnostic only.
  T <- team_check(C, R)
  R[, npv := o_eff + o_poss + d_eff + d_poss]
  R[, poss := (fcoalesce(as.numeric(off_poss), 0) + fcoalesce(as.numeric(def_poss), 0)) / 2]
  R[, poss_pg := poss / games]
  for (k in c("o_eff", "o_poss", "d_eff", "d_poss", "npv")) set(R, j = paste0(k, "_pg"), value = R[[k]] * R$poss_pg / 100)
  repl <- R[poss < REPL_POSS & poss > 0, weighted.mean(npv, poss)]
  R[, npv_repl := npv - repl][, npv_repl_pg := npv_repl * poss_pg / 100]
  setorder(R, -npv)
  attr(R, "meta") <- list(lambda_mult = 1, cal = c(eff = attr(EF, "fit")$cal, poss = attr(PM, "fit")$cal), team_rmse = sqrt(mean(T$gap^2)), team = T, replacement = repl,
                          values = attr(cr, "values"), fit = attr(EF, "fit"), fit_poss = attr(PM, "fit"))
  list(npv = R, credits = cr)
}

save_snapshot <- function(R, date = today_us()) {
  dir.create("data/snapshots", showWarnings = FALSE, recursive = TRUE)
  fwrite(R[, .(date = date, id, name, tm, games, poss, o_eff, o_poss, d_eff, d_poss, npv)],
         file.path("data/snapshots", paste0(date, ".csv")))
}
