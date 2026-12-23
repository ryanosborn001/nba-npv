# 20_rosters.R: which team each player is on today, so a trade shows on the Players page the night after it happens.
# Source: ESPN's public team rosters, read once a night. Only the team label moves: a player keeps his season's
# stats and NPV, because they rate the player and not the team. On/Off is left alone, since it shows what a team
# actually did with him on the floor; until he plays for the new team, his page links to the last team he played for.
# Players on no roster keep their last team. If the rosters look incomplete, last night's good copy is used.

fetch_site_rosters <- function() {
  rbindlist(lapply(seq_len(nrow(TEAMS)), function(i) {
    x <- tryCatch(fromJSON(http_text(sprintf("https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/%s/roster", TEAMS$espn_id[i])),
                           simplifyVector = FALSE), error = function(e) NULL)
    ids <- vapply(x$athletes, function(a) as.character(a$id %||% NA), "")
    if (length(ids)) data.table(id = ids, tm = TEAMS$tm[i])
  }))
}

current_teams <- function(R, new = fetch_site_rosters()) {
  f <- file.path(CFG$paths$cache_dir, "site_rosters.rds")
  n <- if (nrow(new)) new[!is.na(id), .N, by = tm] else data.table(N = integer())
  # every team there with a believable squad, or the whole night's read is thrown away
  if (nrow(n) == nrow(TEAMS) && all(n$N >= 10 & n$N <= 25)) saveRDS(new, f)
  else { warn_data("Rosters: ESPN's rosters were incomplete, so the last good copy was used"); new <- if (file.exists(f)) readRDS(f) else NULL }
  R[, played_tm := tm]
  if (is.null(new)) return(R)
  new <- new[!id %in% new[duplicated(id), id]]     # listed by two teams at once: wait until it settles
  R[new, on = "id", tm := i.tm]
  m <- R[tm != played_tm][order(-poss)]
  log_msg(sprintf("Rosters: %d player(s) moved to a team they haven't played for yet%s", nrow(m),
                  if (nrow(m)) paste0(": ", paste(sprintf("%s %s to %s", m$name, m$played_tm, m$tm), collapse = ", ")) else ""))
  R
}
