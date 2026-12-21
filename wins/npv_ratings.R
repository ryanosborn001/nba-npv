# npv_ratings.R: NPV replaces OpenRAPM as the player ratings in the win projections.
#   offence = O-Eff + O-Poss, defence = D-Eff + D-Poss (points per 100 possessions vs average).
# NPV already blends in last season (at 0.15 weight) and pulls small samples toward replacement,
# so its ratings are used as they are. A rostered player with no NPV gets replacement level:
# the possession-weighted rating of this season's players with fewer than 400 possessions.
# Points per win comes from NPV's own fit (the same figure the contract values use).

npv_rapm <- function(R, fetched) {
  cur <- R[, .(player_id = id, player = name, team = tm, current_team = tm, off = o_eff + o_poss,
               def = d_eff + d_poss, total = npv, poss, se = NA_real_, rookie = FALSE)]
  hist <- data.table(season = integer(), player_id = character(), player = character(), team = character(),
                     off = numeric(), def = numeric(), total = numeric(), poss = numeric(), se = numeric())
  ids <- unique(c(fetched$rosters$espn_id, fetched$player_games$espn_id))
  idm <- data.table(espn_id = ids, player_id = fifelse(ids %in% cur$player_id, ids, NA_character_))
  list(rapm_current = cur, rapm_history = hist, id_map = idm, exported = Sys.time())
}

build_ratings <- function(rapm_cur, rapm_hist, id_map, rosters, k = NULL) {
  fr <- rapm_cur[poss < 400, .(off = weighted.mean(off, poss), def = weighted.mean(def, poss))]
  out <- rapm_cur[, .(player_id, rapm_player = player, off, def, total = off + def, poss_now = poss,
                      rating_basis = "NPV", w_now = 1)]
  attr(out, "fringe") <- fr
  out
}

local({
  orig <- load_params
  load_params <<- function() { p <- orig(); p$points_per_win <- PPW; p }
})
