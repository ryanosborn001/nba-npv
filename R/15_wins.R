# 15_wins.R: win projections for every team, with NPV as the player ratings.
# The model code lives in wins/ (moved from the old stand-alone wins project) and runs in its own
# environment. Team strength = a x (players' NPV, weighted by expected playing share) + b x
# (schedule-adjusted results so far) + home court + rest; the rest of the season is simulated
# 10,000 times from the real record. Injuries come from ESPN's report and wins/overrides.csv.
# Returns NULL (and the site hides the projections) if anything fails or a check does not pass.

run_wins <- function(R, ppw) {
  WE <- new.env(parent = globalenv())
  WE$PPW <- ppw
  for (f in c("utils_wins", "01_fetch_data", "03_player_model", "04_team_model", "05_simulate", "06_wins_added", "07_checks", "npv_ratings"))
    sys.source(file.path("wins", paste0(f, ".R")), envir = WE)
  WE$PARAMS_FILE <- "wins/params.json"
  tryCatch(local({
    fetched <- run_fetch()
    rapm    <- npv_rapm(R, fetched)
    players <- run_player_model(fetched, rapm)
    teams   <- run_team_model(fetched, players)
    sim     <- run_simulation(fetched, players, teams)
    wa      <- run_wins_added(fetched, rapm, players, teams, sim)
    run_checks(fetched, players, teams, sim, wa)
    write_snapshot(sim, teams)
    list(fetched = fetched, players = players, teams = teams, sim = sim, wa = wa, params = load_params())
  }, envir = WE), error = function(e) { warn_data(paste("Win projections not updated:", conditionMessage(e))); NULL })
}
