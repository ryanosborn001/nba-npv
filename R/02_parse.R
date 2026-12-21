# 02_parse.R: one game's ESPN summary -> a clean event table and the box score.
#
# events: one row per play, in ESPN order
#   game_id, seq, period, clock (seconds left in period), t (seconds since tip-off),
#   type_id, type, text, tm (acting team), p1/p2/p3 (ESPN athlete ids),
#   home_score, away_score, scoring, value, pts_att, shot, ft, x, y
# box: one row per player who played: id, name, tm, starter, minutes, points and counting stats

period_len <- function(p) ifelse(p <= 4, 720, 300)
period_start <- function(p) ifelse(p <= 4, (p - 1) * 720, 2880 + (p - 5) * 300)

clock_secs <- function(s) {
  s <- as.character(s)
  out <- numeric(length(s))
  mm <- grepl(":", s, fixed = TRUE)
  parts <- strsplit(s[mm], ":", fixed = TRUE)
  out[mm] <- vapply(parts, function(x) as.numeric(x[1]) * 60 + as.numeric(x[2]), 0)
  out[!mm] <- as.numeric(s[!mm])
  out
}

FT_TYPES   <- c(97:105, 106:108)            # free throws (ESPN type ids)
TECH_FT    <- c(103)                        # technical free throws: no possession attached
FLAGRANT_FT <- c(104, 105, 106, 107, 108)   # flagrant free throws: shooting team keeps the ball

read_game <- function(id) {
  con <- gzfile(pbp_file(id)); txt <- paste(readLines(con, warn = FALSE), collapse = "\n"); close(con)
  fromJSON(txt, simplifyVector = FALSE)
}

parse_box <- function(js, id) {
  rbindlist(lapply(js$boxscore$players, function(tp) {
    tm <- espn_to_tm(tp$team$id)
    st <- tp$statistics[[1]]
    keys <- unlist(st$keys)
    rbindlist(lapply(st$athletes, function(a) {
      if (isTRUE(a$didNotPlay) || length(a$stats) == 0) return(NULL)
      v <- setNames(unlist(a$stats), keys)
      split2 <- function(k) as.numeric(strsplit(v[[k]], "-", fixed = TRUE)[[1]])
      fg <- split2("fieldGoalsMade-fieldGoalsAttempted")
      fg3 <- split2("threePointFieldGoalsMade-threePointFieldGoalsAttempted")
      ft <- split2("freeThrowsMade-freeThrowsAttempted")
      data.table(game_id = id, id = a$athlete$id, name = a$athlete$displayName, tm = tm,
                 pos = a$athlete$position$abbreviation %||% NA_character_, starter = isTRUE(a$starter), min = num(v[["minutes"]]), pts = num(v[["points"]]),
                 fgm = fg[1], fga = fg[2], fg3m = fg3[1], fg3a = fg3[2], ftm = ft[1], fta = ft[2],
                 oreb = num(v[["offensiveRebounds"]]), dreb = num(v[["defensiveRebounds"]]),
                 ast = num(v[["assists"]]), stl = num(v[["steals"]]), blk = num(v[["blocks"]]),
                 tov = num(v[["turnovers"]]), pf = num(v[["fouls"]]), pm = num(v[["plusMinus"]]))
    }))
  }))
}

parse_events <- function(js, id) {
  pl <- js$plays
  part <- function(p, i) { x <- p$participants; if (length(x) >= i) x[[i]]$athlete$id else NA_character_ }
  ev <- rbindlist(lapply(pl, function(p) list(
    seq = as.integer(p$sequenceNumber), period = as.integer(p$period$number), clock = p$clock$displayValue,
    type_id = as.integer(p$type$id), type = gsub("\\s+", " ", p$type$text), text = gsub("\\s+", " ", p$text %||% ""),
    espn_tm = p$team$id %||% NA_character_,
    p1 = part(p, 1), p2 = part(p, 2), p3 = part(p, 3),
    home_score = as.integer(p$homeScore), away_score = as.integer(p$awayScore),
    scoring = isTRUE(p$scoringPlay), value = as.integer(p$scoreValue %||% 0L),
    pts_att = as.integer(p$pointsAttempted %||% 0L), shooting = isTRUE(p$shootingPlay),
    x = num(p$coordinate$x %||% NA), y = num(p$coordinate$y %||% NA))))
  ev[, game_id := id]
  ev[, tm := espn_to_tm(espn_tm)][, espn_tm := NULL]
  ev[, clock := clock_secs(clock)]
  ev[, t := period_start(period) + period_len(period) - clock]
  ev[, ft := type_id %in% FT_TYPES | grepl("^Free Throw", type)]
  ev[, shot := shooting & !ft]
  ev[abs(x) > 1000, `:=`(x = NA, y = NA)]          # ESPN's "no location" sentinel
  ev[, ord := .I]                                  # ESPN array order is chronological; sequenceNumber is not
  ev[]
}
