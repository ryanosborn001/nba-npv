# utils.R: config, logging, polite HTTP, team codes, small helpers.

suppressPackageStartupMessages({
  library(data.table)
  library(httr2)
  library(jsonlite)
  library(yaml)
})

CFG <- yaml::read_yaml("config.yml")$default
for (p in CFG$paths) dir.create(p, recursive = TRUE, showWarnings = FALSE)

RUN <- new.env()
RUN$warnings <- character()
RUN$started  <- Sys.time()
RUN$log_file <- file.path(CFG$paths$log_dir, format(Sys.time(), "run_%Y-%m-%d_%H%M%S.log"))

log_msg <- function(..., level = "INFO") {
  line <- sprintf("[%s] %-5s %s", format(Sys.time(), "%H:%M:%S"), level, paste0(...))
  message(line)
  cat(line, "\n", file = RUN$log_file, append = TRUE)
}
warn_data <- function(msg) {
  RUN$warnings <- unique(c(RUN$warnings, msg))
  log_msg(msg, level = "WARN")
}

`%||%` <- function(a, b) if (is.null(a)) b else a
num <- function(x) suppressWarnings(as.numeric(x))

# ---------- HTTP: plain, identified requests to ESPN's public JSON. A refusal is never worked around.
http_text <- function(url, tries = 3) {
  request(url) |>
    req_user_agent("nba-npv (personal research project; R httr2)") |>
    req_timeout(60) |>
    req_retry(max_tries = tries, backoff = function(i) 2^i) |>
    req_perform() |>
    resp_body_string()
}

save_rds <- function(x, name) saveRDS(x, file.path(CFG$paths$cache_dir, paste0(name, ".rds")))
load_rds <- function(name) readRDS(file.path(CFG$paths$cache_dir, paste0(name, ".rds")))

# ---------- teams: ESPN id, ESPN abbreviation, NBA abbreviation
TEAMS <- fread(text = "
espn_id,espn_abbr,tm,city,name,conf,color
1,ATL,ATL,Atlanta,Hawks,East,#C8102E
2,BOS,BOS,Boston,Celtics,East,#007A33
17,BKN,BKN,Brooklyn,Nets,East,#000000
30,CHA,CHA,Charlotte,Hornets,East,#1D1160
4,CHI,CHI,Chicago,Bulls,East,#CE1141
5,CLE,CLE,Cleveland,Cavaliers,East,#860038
8,DET,DET,Detroit,Pistons,East,#C8102E
11,IND,IND,Indiana,Pacers,East,#002D62
14,MIA,MIA,Miami,Heat,East,#98002E
15,MIL,MIL,Milwaukee,Bucks,East,#00471B
18,NY,NYK,New York,Knicks,East,#006BB6
19,ORL,ORL,Orlando,Magic,East,#0077C0
20,PHI,PHI,Philadelphia,76ers,East,#006BB6
28,TOR,TOR,Toronto,Raptors,East,#CE1141
27,WSH,WAS,Washington,Wizards,East,#002B5C
6,DAL,DAL,Dallas,Mavericks,West,#00538C
7,DEN,DEN,Denver,Nuggets,West,#0E2240
9,GS,GSW,Golden State,Warriors,West,#1D428A
10,HOU,HOU,Houston,Rockets,West,#CE1141
12,LAC,LAC,LA,Clippers,West,#C8102E
13,LAL,LAL,Los Angeles,Lakers,West,#552583
29,MEM,MEM,Memphis,Grizzlies,West,#5D76A9
16,MIN,MIN,Minnesota,Timberwolves,West,#0C2340
3,NO,NOP,New Orleans,Pelicans,West,#0C2340
25,OKC,OKC,Oklahoma City,Thunder,West,#007AC1
21,PHX,PHX,Phoenix,Suns,West,#1D1160
22,POR,POR,Portland,Trail Blazers,West,#E03A3E
23,SAC,SAC,Sacramento,Kings,West,#5A2D81
24,SA,SAS,San Antonio,Spurs,West,#000000
26,UTAH,UTA,Utah,Jazz,West,#002B5C
", colClasses = list(character = "espn_id"))
espn_to_tm <- function(espn_id) TEAMS$tm[match(as.character(espn_id), TEAMS$espn_id)]

# NBA dates are US Eastern
today_us <- function() as.Date(format(Sys.time(), tz = "America/New_York"))
