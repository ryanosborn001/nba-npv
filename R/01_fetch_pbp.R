# 01_fetch_pbp.R: the season's game list and every completed game's ESPN summary
# (play-by-play + box score), kept gzipped in data/raw/pbp/<game_id>.json.gz. ESPN corrects some
# games in the days after they finish, so games from the past RECHECK_DAYS are compared with ESPN's
# current version on every run. Older games are never downloaded again.

ESPN <- "https://site.api.espn.com/apis/site/v2/sports/basketball/nba"

fetch_games <- function(season = CFG$season) {
  log_msg("Games: 30 team schedules")
  sched_dir <- file.path(CFG$paths$raw_dir, "schedule")
  if (season != CFG$season) sched_dir <- file.path(sched_dir, season)      # earlier seasons kept apart
  dir.create(sched_dir, showWarnings = FALSE, recursive = TRUE)
  all <- rbindlist(lapply(TEAMS$espn_id, function(id) {
    f <- file.path(sched_dir, paste0(id, ".json"))
    txt <- tryCatch(http_text(sprintf("%s/teams/%s/schedule?season=%d&seasontype=2", ESPN, id, season)),
                    error = function(e) { warn_data(sprintf("Schedule %s: download failed, using last copy", id)); NULL })
    if (!is.null(txt)) writeLines(txt, f)
    js <- fromJSON(f, simplifyVector = FALSE)
    rbindlist(lapply(js$events, function(e) {
      cmp <- e$competitions[[1]]
      side <- function(w) Filter(function(x) x$homeAway == w, cmp$competitors)[[1]]
      notes <- vapply(cmp$notes %||% list(), function(n) n$headline %||% "", "")
      data.table(game_id = e$id,
                 start_utc = as.POSIXct(e$date, format = "%Y-%m-%dT%H:%MZ", tz = "UTC"),
                 home = espn_to_tm(side("home")$team$id), away = espn_to_tm(side("away")$team$id),
                 completed = isTRUE(cmp$status$type$completed),
                 cup_final = (cmp$type$abbreviation %||% "") == "CC" ||
                             any(grepl("Cup Championship", notes, ignore.case = TRUE)))
    }))
  }))
  games <- unique(all, by = "game_id")
  games[, date := as.Date(format(start_utc, tz = "America/New_York"))]
  setorder(games, start_utc)
  games[]
}

RECHECK_DAYS <- 7

pbp_file <- function(id) file.path(CFG$paths$raw_dir, "pbp", paste0(id, ".json.gz"))

write_pbp <- function(txt, id) { con <- gzfile(pbp_file(id), "w"); writeLines(txt, con); close(con) }

# the parts of a game file the ratings and site use; anything else in it can change without mattering
game_content <- function(js, id) list(
  events = parse_events(js, id),
  players = lapply(js$boxscore$players, function(tp) lapply(tp$statistics[[1]]$athletes, function(a)
    list(a$athlete$id, a$athlete$displayName, a$athlete$position$abbreviation, a$starter, a$didNotPlay, a$reason, unlist(a$stats)))),
  teams = lapply(js$boxscore$teams, function(t) lapply(t$statistics, function(x) list(x$name, x$displayValue))))

# Compare recent games with ESPN's current version and take any corrections. A corrected version is only kept
# if it is complete, parses, and matches its box score at least as well as the version it replaces.
recheck_pbp <- function(recent) {
  changed <- refused <- character(); checked <- misses <- 0L
  for (r in seq_len(nrow(recent))) {
    g <- recent[r]; id <- g$game_id
    if (misses >= 3L) break                                    # ESPN isn't answering: leave the rest for the next run
    txt <- tryCatch(http_text(sprintf("%s/summary?event=%s", ESPN, id), tries = 2), error = function(e) NULL)
    Sys.sleep(0.25)
    if (is.null(txt)) { misses <- misses + 1L; next }
    misses <- 0L; checked <- checked + 1L
    same <- tryCatch(identical(game_content(fromJSON(txt, simplifyVector = FALSE), id), game_content(read_game(id), id)), error = function(e) NA)
    if (isTRUE(same)) next
    if (is.na(same)) { refused <- c(refused, id); next }
    old <- tempfile(); file.copy(pbp_file(id), old)
    gap <- function() process_game(id, g$home, g$away)$check
    ok <- tryCatch({ a <- gap(); write_pbp(txt, id); b <- gap()
      b$pts_gap <= a$pts_gap && b$bad_lineup_rows <= a$bad_lineup_rows && b$chances_a + b$chances_b >= 0.95 * (a$chances_a + a$chances_b) },
      error = function(e) FALSE)
    if (!isTRUE(ok)) { file.copy(old, pbp_file(id), overwrite = TRUE); unlink(old); refused <- c(refused, id); next }
    unlink(old); forget_game(id); changed <- c(changed, id)
  }
  log_msg(sprintf("Re-check: %d of %d games from the past %d days compared with ESPN, %d corrected%s", checked, nrow(recent), RECHECK_DAYS,
                  length(changed), if (length(changed)) paste0(" (", paste(changed, collapse = ", "), ")") else ""))
  if (length(refused)) log_msg(sprintf("Re-check: kept our version of %s, ESPN's current one didn't pass the checks", paste(refused, collapse = ", ")))
  invisible(changed)
}

# drop everything saved from a game's old version, so this run rebuilds it: parsed game, On/Off roster listing, wins model box score
forget_game <- function(gid) {
  unlink(c(game_cache(gid), file.path("data/wins/cache/box_v2", paste0(gid, ".rds"))))
  f <- file.path(CFG$paths$cache_dir, "roster_listings.rds")
  if (file.exists(f)) { L <- readRDS(f); saveRDS(L[!game_id %in% gid], f) }
}

fetch_pbp <- function(games) {
  dir.create(file.path(CFG$paths$raw_dir, "pbp"), showWarnings = FALSE, recursive = TRUE)
  want <- games[completed == TRUE & cup_final == FALSE, game_id]
  have <- want[file.exists(pbp_file(want))]
  todo <- setdiff(want, have)
  log_msg(sprintf("Play-by-play: %d completed games, %d new to download", length(want), length(todo)))
  failed <- character()
  for (id in todo) {
    txt <- tryCatch(http_text(sprintf("%s/summary?event=%s", ESPN, id)), error = function(e) NULL)
    ok <- !is.null(txt) && grepl('"plays"', txt, fixed = TRUE)
    if (ok) write_pbp(txt, id) else failed <- c(failed, id)
    Sys.sleep(0.25)                       # be polite
  }
  if (length(failed)) warn_data(sprintf("Play-by-play: %d game(s) could not be downloaded (%s)",
                                        length(failed), paste(head(failed, 5), collapse = ", ")))
  today <- as.Date(format(Sys.time(), tz = "America/New_York"))
  recent <- games[game_id %in% have & date >= today - RECHECK_DAYS]
  # a problem here only means a correction waits for the next run
  if (nrow(recent)) tryCatch(recheck_pbp(recent), error = function(e) warn_data(paste("Re-check of recent games stopped:", conditionMessage(e))))
  intersect(want, sub("\\.json\\.gz$", "", list.files(file.path(CFG$paths$raw_dir, "pbp"))))
}
