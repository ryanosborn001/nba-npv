# run_pipeline.R: NPV (Net Possession Value), one command from download to site.
#   Rscript run_pipeline.R
# games -> play-by-play -> events, lineups, chances -> checks -> O/D-Poss, O/D-Eff -> NPV -> the site

setwd(dirname(normalizePath(sub("--file=", "", grep("--file=", commandArgs(FALSE), value = TRUE)[1]))))
for (f in c("utils", "01_fetch_pbp", "02_parse", "03_lineups_chances", "04_build_games", "05_poss", "06_eff", "07_team_totals", "08_npv", "09_checks", "10_build_site", "11_publish", "12_player_info", "13_contract", "14_oncourt", "15_wins", "16_recent", "17_onoff", "18_profile", "19_positions", "20_rosters", "21_shots", "22_elements", "23_teams", "24_sections"))
  source(file.path("R", paste0(f, ".R")))

log_msg("=== NPV: pipeline start ===")
games <- fetch_games(); save_rds(games, "games")
invisible(fetch_pbp(games))
S <- build_games(games)

# minutes check across all player-games (rebuilt lineups vs box score)
L <- as.matrix(S$events[, c(paste0("a", 1:5), paste0("b", 1:5)), with = FALSE])
dt <- S$events[, .(dt = pmax(0, shift(t, -1, fill = NA) - t)), by = game_id]$dt
dt[is.na(dt)] <- 0
mins <- data.table(game_id = rep(S$events$game_id, 10), id = as.vector(L), secs = rep(dt, 10))[
  !is.na(id), .(secs = sum(secs)), by = .(game_id, id)]
mm <- merge(S$box[!is.na(min), .(game_id, id, min)], mins, by = c("game_id", "id"), all.x = TRUE)
mm[is.na(secs), secs := 0]
S$min_within1 <- mean(abs(mm$secs / 60 - mm$min) <= 1)
S$player_minutes <- mm

run_checks_stage1(S)
save_rds(S$events, "events"); save_rds(S$chances, "chances"); save_rds(S$box, "box")
C <- S$chances
log_msg(sprintf("Chances: %d (%d after garbage time removed) | %.3f points per chance | %.1f%% start from an offensive rebound",
                nrow(C), sum(!C$garbage), mean(C$pts), 100 * mean(C$start_type == "oreb")))
N <- build_npv(C, S$events, S$box)
R <- N$npv; M <- attr(R, "meta")
save_rds(R, "npv"); save_rds(N$credits, "credits"); save_snapshot(R)
log_msg(sprintf("Chance values: after steal %.2f, after turnover %.2f, after make %.2f, after def. rebound %.2f, after off. rebound %.2f | rebound swing %.2f",
                M$values$V[["after_steal"]], M$values$V[["after_tov"]], M$values$V[["after_make"]], M$values$V[["dreb"]], M$values$V[["oreb"]], M$values$swing))
log_msg(sprintf("Eff model: %d shot chances | home court %+.1f per 100 | prior R2 off %.2f def %.2f",
                M$fit$n_rows, M$fit$home, M$fit$r2_off, M$fit$r2_def))
log_msg(sprintf("Poss model: %d chances | prior R2 off %.2f def %.2f", M$fit_poss$n_rows, M$fit_poss$r2_off, M$fit_poss$r2_def))
log_msg(sprintf("Replacement level %+.1f | last season's chances weighted %.2f", M$replacement, M$prev_weight))
K <- contract_values(R, player_info(R$id), S$events, games); KM <- attr(K, "meta")
log_msg(sprintf("Contracts: %.0f%% of players have a salary | %.1f points per win | $%.1fM per win over replacement",
                100 * KM$coverage, KM$points_per_win, KM$dollars_per_win / 1e6))
OC <- oncourt_stats(S$events, C)
WN <- run_wins(R, KM$points_per_win)
# site positions: replaces ESPN's label from here on (the ratings above only use positions to start guards, forwards and centres from the same average); a failure keeps ESPN's
tryCatch({ XP <- player_positions(S$box); S$box[, pos := XP$pos[match(id, XP$id)]]
  log_msg(sprintf("Positions: %d changed from ESPN's label", XP[pos != espn, .N])) }, error = function(e) warn_data(paste("Positions not corrected:", conditionMessage(e))))
# a failure here only leaves the season stats off the player pages
PF <- tryCatch(player_profile(S$events, C, S$box, R), error = function(e) { warn_data(paste("Player season stats not updated:", conditionMessage(e))); NULL })
# what each factor is made of; a failure only leaves the breakdowns off the player pages
EL <- tryCatch(factor_elements(C, S$events, R, N$credits), error = function(e) { warn_data(paste("Factor breakdowns are missing today:", conditionMessage(e))); NULL })
# today's teams, for the site only: everything above uses the team each player actually played for
RT <- tryCatch(current_teams(copy(R)), error = function(e) { warn_data(paste("Rosters not updated:", conditionMessage(e))); R })
# the Teams tab; a failure hides it for the day
TP <- tryCatch(team_page_data(C, S$events, R, S$box, games, WN), error = function(e) { warn_data(paste("Team pages not updated:", conditionMessage(e))); NULL })
build_site(RT, N$credits, S$box, games, K, N$own, OC, WN, PF = PF, EL = EL, TP = TP)
# a failure here leaves yesterday's On/Off files in place and never blocks the rest of the site
tryCatch(build_onoff(S$chances, S$events, S$box), error = function(e) warn_data(paste("On/off data not updated:", conditionMessage(e))))
# the same for the shot charts
tryCatch(build_shots(S$events, RT), error = function(e) warn_data(paste("Shot charts not updated:", conditionMessage(e))))
tryCatch(keep_full_site(), error = function(e) warn_data(paste("Stored full site not updated:", conditionMessage(e))))
# the homepage and the other sections; a failure leaves yesterday's in place
tryCatch(build_sections(RT), error = function(e) warn_data(paste("Homepage not updated:", conditionMessage(e))))
publish_site()
top <- R[poss >= 800][1:5]
log_msg("Top NPV (800+ possessions): ", paste(sprintf("%s %+.1f", top$name, top$npv), collapse = ", "))
log_msg(sprintf("=== done in %.0f s; %d data warning(s) ===",
                as.numeric(difftime(Sys.time(), RUN$started, units = "secs")), length(RUN$warnings)))
