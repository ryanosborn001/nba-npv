# 01_fetch_pbp.R: the season's game list and every completed game's ESPN summary
# (play-by-play + box score). A finished game never changes, so each is downloaded once
# and kept gzipped in data/raw/pbp/<game_id>.json.gz.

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

pbp_file <- function(id) file.path(CFG$paths$raw_dir, "pbp", paste0(id, ".json.gz"))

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
    if (ok) { con <- gzfile(pbp_file(id), "w"); writeLines(txt, con); close(con) } else failed <- c(failed, id)
    Sys.sleep(0.25)                       # be polite
  }
  if (length(failed)) warn_data(sprintf("Play-by-play: %d game(s) could not be downloaded (%s)",
                                        length(failed), paste(head(failed, 5), collapse = ", ")))
  intersect(want, sub("\\.json\\.gz$", "", list.files(file.path(CFG$paths$raw_dir, "pbp"))))
}
