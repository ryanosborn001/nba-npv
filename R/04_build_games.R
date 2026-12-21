# 04_build_games.R: parse every cached game once (results kept in data/cache/games/<id>.rds),
# then stack them into season tables:
#   events  : every play, with the 10 players on court and its chance number
#   chances : one row per chance: game, offence, defence, the 5 + 5 on court, start/end type,
#             points, time, score margin at the start and a garbage-time flag
#   box     : ESPN box score per player-game
#   checks  : one row per game with the Stage 1 data checks

game_cache <- function(id) file.path(CFG$paths$cache_dir, "games", paste0(id, ".rds"))
PARSE_VERSION <- 4L     # bump to force a re-parse of every game after a parser change

process_game <- function(id, home, away) {
  js  <- read_game(id)
  box <- parse_box(js, id)
  ev  <- parse_events(js, id)
  LU  <- lineups_for_game(ev, box)
  CH  <- chances_for_game(ev, LU$teams)
  L <- LU$L; teams <- LU$teams
  ev[, chance := CH$event_chance]
  ev[, paste0("a", 1:5) := as.data.table(L[, 1:5])]          # teams[1] side
  ev[, paste0("b", 1:5) := as.data.table(L[, 6:10])]         # teams[2] side
  ev[, side_a := teams[1]]

  C <- CH$chances
  C[, `:=`(game_id = id, def = ifelse(off == teams[1], teams[2], teams[1]))]
  first_off <- C$off == teams[1]
  Ls <- L[C$start, , drop = FALSE]
  offL <- ifelse(matrix(first_off, nrow(C), 5), Ls[, 1:5, drop = FALSE], Ls[, 6:10, drop = FALSE])
  defL <- ifelse(matrix(first_off, nrow(C), 5), Ls[, 6:10, drop = FALSE], Ls[, 1:5, drop = FALSE])
  C[, paste0("o", 1:5) := as.data.table(offL)]
  C[, paste0("d", 1:5) := as.data.table(defL)]
  C[, `:=`(period = ev$period[start], t_start = ev$t[start], t_end = ev$t[end])]
  # score before the chance starts (from the previous play), from the offence's side
  hs <- c(0L, ev$home_score)[C$start]; as <- c(0L, ev$away_score)[C$start]
  C[, margin := ifelse(off == home, hs - as, as - hs)]
  secs_left <- ev$clock[C$start]
  C[, garbage := period >= 4 & secs_left <= CFG$garbage_secs_left & abs(margin) > CFG$garbage_margin]

  # ---- checks
  tp <- box[, .(box_pts = sum(pts)), by = tm]
  cp <- C[, .(ch_pts = sum(pts)), by = .(tm = off)]
  tp <- merge(merge(tp, cp, by = "tm", all = TRUE), CH$tech_pts[, .(tm, tech = pts)], by = "tm", all = TRUE)
  tp[is.na(tech), tech := 0][is.na(ch_pts), ch_pts := 0]
  mins <- merge(box[, .(id, min)], minutes_from_lineups(ev, L), by = "id", all.x = TRUE)
  mins[is.na(secs), secs := 0]
  bad_rows <- sum(apply(L, 1, function(r) anyNA(r) || anyDuplicated(r[1:5]) > 0 || anyDuplicated(r[6:10]) > 0))
  chk <- data.table(game_id = id,
                    pts_ok = all(tp$box_pts == tp$ch_pts + tp$tech),
                    pts_gap = sum(abs(tp$box_pts - tp$ch_pts - tp$tech)),
                    max_min_gap = max(abs(mins$secs / 60 - mins$min)),
                    n_min_gap2 = sum(abs(mins$secs / 60 - mins$min) > 2),
                    bad_lineup_rows = bad_rows,
                    unrecorded = sum(C$end_type == "unrecorded"),
                    lineup_issues = length(LU$issues),
                    chances_a = sum(C$off == teams[1]), chances_b = sum(C$off == teams[2]))
  list(version = PARSE_VERSION, events = ev, chances = C, box = box, check = chk, issues = LU$issues)
}

build_games <- function(games) {
  dir.create(file.path(CFG$paths$cache_dir, "games"), showWarnings = FALSE)
  ids <- games[completed == TRUE & cup_final == FALSE & file.exists(pbp_file(game_id))]
  todo <- ids[!vapply(game_id, function(g) file.exists(game_cache(g)) &&
                        identical(readRDS(game_cache(g))$version, PARSE_VERSION), TRUE)]
  log_msg(sprintf("Parse: %d games, %d new or changed", nrow(ids), nrow(todo)))
  for (r in seq_len(nrow(todo))) {
    g <- todo[r]
    res <- tryCatch(process_game(g$game_id, g$home, g$away), error = function(e) {
      warn_data(sprintf("Game %s could not be parsed: %s", g$game_id, conditionMessage(e))); NULL })
    if (!is.null(res)) saveRDS(res, game_cache(g$game_id))
  }
  parts <- lapply(ids$game_id, function(g) if (file.exists(game_cache(g))) readRDS(game_cache(g)))
  parts <- Filter(Negate(is.null), parts)
  out <- list(events  = rbindlist(lapply(parts, `[[`, "events"), fill = TRUE),
              chances = rbindlist(lapply(parts, `[[`, "chances"), fill = TRUE),
              box     = rbindlist(lapply(parts, `[[`, "box")),
              checks  = rbindlist(lapply(parts, `[[`, "check")))
  out$chances <- merge(out$chances, games[, .(game_id, date, home, away)], by = "game_id")
  out
}
