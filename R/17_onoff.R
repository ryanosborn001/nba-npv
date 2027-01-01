# 17_onoff.R: data for the On/Off page: writes docs/season/onoff/index.js and one file per team.
# One row per team x game x five-man lineup x garbage flag, holding counts for both ends of the floor and seconds.
# The browser adds up the rows it needs (site/onoff_calc.js), so any two teammates work without precomputing.
# Actual results, not adjusted. Technical free throws are included, so ratings match the scoreboard.

build_onoff <- function(C, E, B) {
C <- copy(C); E <- copy(E)
setorder(E, game_id, ord)
A5 <- paste0("a", 1:5); B5 <- paste0("b", 1:5)
G <- unique(C[, .(game_id, date, home, away)])[order(date, game_id)]
PL <- B[, .(name = name[.N]), by = id][order(as.numeric(id))]; PL[, ix := .I - 1L]
key5 <- function(M) {                                    # sorted player indexes, order of the five does not matter
  I <- matrix(PL$ix[match(as.vector(M), PL$id)], ncol = 5)
  I <- matrix(I[order(row(I), I)], ncol = 5, byrow = TRUE)
  do.call(paste, c(as.data.frame(I), sep = ","))
}
# ---------- seconds: the gap before a play belongs to the five on court AT that play (the old check gave it to the
# five before it, which hands time to the player who has just been subbed out)
E[, `:=`(t0 = shift(t, fill = 0), hs0 = shift(home_score, fill = 0L), as0 = shift(away_score, fill = 0L)), by = game_id]
E[, secs := pmax(0, t - t0)]
E[, garb := period >= 4 & clock <= CFG$garbage_secs_left & abs(hs0 - as0) > CFG$garbage_margin]
E[, `:=`(la = key5(as.matrix(E[, A5, with = FALSE])), lb = key5(as.matrix(E[, B5, with = FALSE])))]
g2 <- G[match(E$game_id, game_id)]
E[, side_b := fifelse(side_a == g2$home, g2$away, g2$home)]
E[, tech1 := ft & grepl("Technical", type) & scoring]
TIME <- rbind(E[, .(game_id, tm = side_a, lu = la, garb, secs, techO = as.integer(tech1 & tm == side_a), techD = as.integer(tech1 & tm == side_b))],
              E[, .(game_id, tm = side_b, lu = lb, garb, secs, techO = as.integer(tech1 & tm == side_b), techD = as.integer(tech1 & tm == side_a))])
TIME <- TIME[, .(secs = as.integer(round(sum(secs))), techO = sum(techO), techD = sum(techD)), by = .(game_id, tm, lu, garb)]

# ---------- shots and free throws, counted for the lineups that started the chance
S <- E[!is.na(chance) & (shot | ft) & !grepl("Technical", type)]
S[, zone := shot_zone(type, text, x, y, pts_att, ft)]
S[, hv := grepl("Heave", type)]                          # end-of-period heaves: kept out of shooting stats, as on the site
# three-point luck: what each three was worth given who took it. A shooter's percentage = his makes this season + half of last season's,
# with 300 league-average attempts mixed in (weights that best predicted the second half of this season from the first)
THR <- function(x) x[shot & pts_att == 3 & !grepl("Heave", type), .(a = .N, m = sum(scoring)), by = .(id = p1)]
now3 <- THR(E); PF3 <- file.path(CFG$paths$cache_dir, "events_prev.rds")
old3 <- if (file.exists(PF3)) THR(as.data.table(readRDS(PF3))) else now3[0]
lg3 <- now3[, sum(m) / sum(a)]
Q3 <- merge(now3, old3, by = "id", all.x = TRUE, suffixes = c("", "0")); Q3[is.na(a0), `:=`(a0 = 0L, m0 = 0L)]
Q3[, p3 := (m + .5 * m0 + 300 * lg3) / (a + .5 * a0 + 300)]
S[, x3 := 0]; S[shot & !hv & pts_att == 3, x3 := Q3$p3[match(p1, Q3$id)]]; S[is.na(x3), x3 := lg3]
SH <- S[, .(e3 = sum(x3), fga = sum(shot & !hv), fgm = sum(shot & scoring), a3 = sum(shot & !hv & pts_att == 3), m3 = sum(shot & scoring & pts_att == 3),
            ra = sum(shot & zone == "rim"), rm = sum(shot & zone == "rim" & scoring), fta = sum(ft), ftm = sum(ft & scoring)), by = .(game_id, chance)]
CC <- merge(C, SH, by = c("game_id", "chance"), all.x = TRUE)
SHK <- c("fga", "fgm", "a3", "m3", "ra", "rm", "fta", "ftm")
for (k in SHK) set(CC, which(is.na(CC[[k]])), k, 0L)
set(CC, which(is.na(CC$e3)), "e3", 0)
CC[, gap := pts - (2 * fgm + m3 + ftm)]                  # points = 2 FGM + 3PM + FTM, so they need not be stored
if (CC[, sum(abs(gap))] > 10) stop("shots and free throws do not add up to the points")   # ESPN sometimes scores a made free throw as 0
CC[, `:=`(poss = as.integer(start_type != "oreb"), tov = as.integer(end_type %in% c("tov_live", "tov_dead")),
          orb = as.integer(end_type == "miss_oreb"), drb = as.integer(end_type == "miss_dreb"))]
CC[, sc := 1L - tov]                                     # scoring chance = any chance that did not end in a turnover
CC[, `:=`(lo = key5(as.matrix(CC[, paste0("o", 1:5), with = FALSE])), ld = key5(as.matrix(CC[, paste0("d", 1:5), with = FALSE])))]
K <- c("poss", "sc", "tov", "orb", "drb", SHK, "e3")
CNT <- merge(CC[, c(list(tm = off[1]), lapply(.SD, sum)), by = .(game_id, off, lu = lo, garb = garbage), .SDcols = K][, off := NULL],
             CC[, c(list(tm = def[1]), lapply(.SD, sum)), by = .(game_id, def, lu = ld, garb = garbage), .SDcols = K][, def := NULL],
             by = c("game_id", "tm", "lu", "garb"), all = TRUE, suffixes = c("O", "D"))
R <- merge(TIME, CNT, by = c("game_id", "tm", "lu", "garb"), all = TRUE)
STAT <- c("secs", paste0(c(K, "tech"), "O"), paste0(c(K, "tech"), "D"))
for (k in STAT) set(R, which(is.na(R[[k]])), k, 0L)
R <- R[rowSums(R[, ..STAT]) > 0]
# expected threes are stored as whole tenths; the rounding is carried from row to row, so sums stay exact
R <- merge(R, G[, .(game_id, date)], by = "game_id"); setorder(R, tm, date, game_id, lu, garb); R[, date := NULL]
for (k in c("e3O", "e3D")) { R[, cum := round(10 * cumsum(get(k))), by = tm]; R[, (k) := NULL]; R[, (k) := as.integer(cum - shift(cum, fill = 0)), by = tm] }
R[, cum := NULL]

# ---------- who was on which roster, and when. ESPN's box score lists dressed players, including those who did not play.
# Each run of listings with one team is a stint. First stint of the season reaches back to the opener, the last one reaches
# forward to today; at a trade the stint ends at the last listing with the old team and starts at the first with the new.
LF <- file.path(CFG$paths$cache_dir, "roster_listings.rds")
LST <- if (file.exists(LF)) readRDS(LF) else data.table(game_id = character(), tm = character(), id = character())
fix_tm <- c(NO = "NOP", NY = "NYK", GS = "GSW", SA = "SAS", WSH = "WAS", UTAH = "UTA")
new <- setdiff(G$game_id, LST$game_id)
if (length(new)) {
  LST <- rbind(LST, rbindlist(lapply(new, function(id) {
    con <- gzfile(file.path(CFG$paths$raw_dir, "pbp", paste0(id, ".json.gz"))); on.exit(close(con))
    js <- fromJSON(paste(readLines(con, warn = FALSE), collapse = "\n"), simplifyVector = FALSE)$boxscore$players
    rbindlist(lapply(js, function(tp) { a <- tp$team$abbreviation; if (a %in% names(fix_tm)) a <- fix_tm[[a]]
      data.table(game_id = id, tm = a, id = vapply(tp$statistics[[1]]$athletes, function(x) x$athlete$id, "")) }))
  })))
  saveRDS(LST, LF)
}
TG <- rbind(G[, .(game_id, date, tm = home)], G[, .(game_id, date, tm = away)])[order(tm, date, game_id)]
TG[, gi := seq_len(.N) - 1L, by = tm]                    # index of the game in the team's own schedule
LST <- merge(LST[id %in% PL$id], TG, by = c("game_id", "tm"))[order(id, date, game_id)]
# a lone listing with another team on a night he is also listed with his current team is an ESPN error: ignore it for stints
LST[, n_day := uniqueN(tm), by = .(id, date)]
LST <- LST[!(n_day > 1 & tm != shift(tm, fill = "") & tm != shift(tm, -1, fill = "") )]
LST[, run := rleid(tm), by = id]
ST <- LST[, .(tm = tm[1], from = min(gi), to = max(gi)), by = .(id, run)]
ST[, `:=`(first = run == min(run), last = run == max(run)), by = id]
ST[first == TRUE, from := 0L]
ST[last == TRUE, to := TG[, max(gi), by = tm][match(ST[last == TRUE]$tm, tm), V1]]
# a player who appeared for a team but has no stint there (bad listing) still shows as "on" in that game; not offered as a stint

# ---------- write
# Counts are one character each (character code 35 + count, skipping the backslash, so 0..90), one string per statistic, one position per row. Scoring chances are stored
# as x = sc + tov - poss - orb (nearly always 0; 0,-1,1,-2,2 -> 0,1,2,3,4), so sc = poss + orb + x - tov.
R <- merge(R, TG[, .(game_id, tm, gi)], by = c("game_id", "tm"))
setorder(R, tm, gi, lu, garb)
en <- function(v) { stopifnot(v >= 0, v <= 90); k <- as.integer(v) + 35L; intToUtf8(k + (k >= 92L)) }
big <- R[, do.call(pmax, .SD) > 90, .SDcols = setdiff(STAT, "secs")]      # too big for one character: split that row in two
if (any(big)) { h <- R[big]; for (k in STAT) { set(R, which(big), k, h[[k]] %/% 2L); set(h, j = k, value = h[[k]] - h[[k]] %/% 2L) }
  R <- rbind(R, h); setorder(R, tm, gi, lu, garb) }
zz <- function(v) ifelse(v < 0, -2L * v - 1L, 2L * v)
for (h in c("O", "D")) R[, paste0("x", h) := zz(get(paste0("sc", h)) + get(paste0("tov", h)) - get(paste0("poss", h)) - get(paste0("orb", h)))]
OUTK <- as.vector(outer(c("poss", "x", "tov", "orb", "drb", SHK, "tech", "e3"), c("O", "D"), paste0))
enc_team <- function(tt) {
  r <- R[tm == tt]; lus <- r[, .N, by = lu][order(-N)]$lu
  ids <- sort(unique(as.integer(unlist(strsplit(lus, ",")))))
  s <- ST[tm == tt][order(id, from)]
  L <- matrix(match(as.integer(unlist(strsplit(lus, ","))), ids) - 1L, nrow = 5)
  g <- TG[tm == tt]
  list(d = format(g$date, "%m%d"),
       p = lapply(ids, function(i) { w <- s[id == PL$id[i + 1]]; list(PL$id[i + 1], PL$name[i + 1], as.integer(rbind(w$from, w$to))) }),
       l = en(as.vector(L)),                                          # five local player indexes per lineup
       g = c(r$gi[1], diff(r$gi)), u = match(r$lu, lus) - 1L, b = en(as.integer(r$garb)), t = r$secs,
       s = vapply(OUTK, function(k) en(r[[k]]), "", USE.NAMES = FALSE))
}
tms <- sort(unique(R$tm))
PER <- lapply(tms, enc_team)
D <- list(season = CFG$season_label, through = format(max(G$date)), stats = OUTK, teams = setNames(PER, tms))
lg <- R[, lapply(.SD, sum), by = garb, .SDcols = STAT][order(garb)]
D$lgk <- STAT
D$lg <- lapply(0:1, function(k) as.numeric(unlist(lg[garb == as.logical(k), ..STAT])))   # league totals: [non-garbage, garbage]
clean <- function(js) {
js <- gsub('"season":\\["([^"]+)"\\]', '"season":"\\1"', js); js <- gsub('"through":\\["([^"]+)"\\]', '"through":"\\1"', js)
js <- gsub('\\[\\["([0-9]+)"\\],\\["([^]]*)"\\],', '["\\1","\\2",', js)
  js <- gsub('"(l|b)":\\["([^"]+)"\\]', '"\\1":"\\2"', js)
  js
}
# one small file per team, so the page loads only the team on screen
SD <- file.path(CFG$paths$site_dir, "onoff"); dir.create(SD, showWarnings = FALSE)
H <- D; H$teams <- setNames(rep(list(NULL), length(tms)), tms); H$teams <- NULL
writeLines(paste0("window.ONOFF=", sub("\\}$", ",\"teams\":{}}", clean(toJSON(H, digits = NA))), ";"), file.path(SD, "index.js"))
for (i in seq_along(tms)) writeLines(paste0("ONOFF.teams.", tms[i], "=", clean(toJSON(PER[[i]], digits = NA)), ";"), file.path(SD, paste0(tms[i], ".js")))
# the home page's On/Off picture: every player's team per 100 possessions with him on and off the floor, [offence on, defence on, offence off, defence off].
# The same sums as onoff_calc.js with one player picked: his time with the team only, every minute counted (the page's own starting settings, OO_SET)
WIN <- ST[, .(gi = unlist(Map(seq, from, to))), by = .(id, tm)]; WIN[, ix := PL$ix[match(id, PL$id)]]
Z <- R[, .(ptsO = sum(2 * fgmO + m3O + ftmO + techO), possO = sum(possO), ptsD = sum(2 * fgmD + m3D + ftmD + techD), possD = sum(possD)), by = .(tm, gi, lu)]
TOT <- Z[, lapply(.SD, sum), by = .(tm, gi), .SDcols = c("ptsO", "possO", "ptsD", "possD")]
ONL <- Z[, .(ix = as.integer(unlist(strsplit(lu, ",")))), by = .(tm, gi, lu, ptsO, possO, ptsD, possD)][, lapply(.SD, sum), by = .(tm, gi, ix), .SDcols = c("ptsO", "possO", "ptsD", "possD")]
HM <- merge(merge(WIN, TOT, by = c("tm", "gi")), ONL, by = c("tm", "gi", "ix"), all.x = TRUE, suffixes = c("", "1"))
for (k in c("ptsO1", "possO1", "ptsD1", "possD1")) set(HM, which(is.na(HM[[k]])), k, 0)
HM <- HM[, lapply(.SD, sum), by = .(id, tm), .SDcols = c("ptsO", "possO", "ptsD", "possD", "ptsO1", "possO1", "ptsD1", "possD1")]
HM[, `:=`(a = 100 * ptsO1 / possO1, b = 100 * ptsD1 / possD1, c = 100 * (ptsO - ptsO1) / (possO - possO1), d = 100 * (ptsD - ptsD1) / (possD - possD1))]
HM <- HM[is.finite(a + b + c + d) & pmin(possO1, possD1, possO - possO1, possD - possD1) >= 200]   # fewer is what the On/Off page marks as a small sample (OO_SMALL)
HL <- lapply(split(HM, by = "id"), function(h) setNames(lapply(seq_len(nrow(h)), function(i) round(c(h$a[i], h$b[i], h$c[i], h$d[i]), 7)), h$tm))
writeLines(paste0("window.NPVOO=", toJSON(HL, digits = NA), ";"), file.path(SD, "home.js"))
log_msg(sprintf("On/off: %d games, %d lineup rows, %d team files", nrow(G), nrow(R), length(tms)))
invisible(TRUE)
}
