# 12_player_info.R: per-player facts from ESPN's public core API (the same provider as the play-by-play).
#   experience: season number in the NBA (1 = rookie, 2 = sophomore)
#   contract:   this season's salary and years left on the deal (counting this season)
# Cached in data/cache/player_info.rds; a player is re-fetched when missing or older than 7 days.

CORE <- "https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba"

fetch_one_info <- function(id, season = CFG$season) {
  get <- function(u) tryCatch(fromJSON(http_text(u), simplifyVector = FALSE), error = function(e) NULL)
  a <- get(sprintf("%s/seasons/%d/athletes/%s", CORE, season, id))
  k <- get(sprintf("%s/athletes/%s/contracts/%d", CORE, id, season))
  data.table(id = id,
             exp = num(a$experience$years %||% NA),
             draft = a$draft$displayText %||% NA_character_,
             salary = num(k$salary %||% NA),
             years_left = num(k$yearsRemaining %||% NA),
             option = num(k$optionType %||% NA),
             fetched = Sys.Date())
}

player_info <- function(ids, max_age = 7) {
  f <- file.path(CFG$paths$cache_dir, "player_info.rds")
  I <- if (file.exists(f)) readRDS(f) else data.table(id = character(), fetched = as.Date(character()))
  need <- setdiff(ids, I[fetched >= Sys.Date() - max_age, id])
  if (length(need)) {
    log_msg(sprintf("Player info: fetching %d player(s) from ESPN", length(need)))
    new <- rbindlist(lapply(need, function(id) { Sys.sleep(0.15); fetch_one_info(id) }), fill = TRUE)
    I <- rbind(I[!id %in% need], new, fill = TRUE)
    saveRDS(I, f)
  }
  I[id %in% ids]
}
