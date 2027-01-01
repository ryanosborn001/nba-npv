# 21_shots.R: shot charts for the player pages: writes docs/season/shots/<team>.js, fetched when a profile is opened.
# Shots are grouped into hexagons of 2 x 2 feet (ESPN gives whole feet, so every hexagon covers the same four spots).
# Size = attempts. Colour = points per shot above the league from the same distance, averaged with his shots nearby
# and pulled toward the league when there are few of them. Zones are the site's own (shot_zone in R/06_eff.R); heaves are left out.

SHOTS_MIN <- 20L     # fewer attempts than this: no chart
SHOTS_NEAR <- 2.6    # feet: how quickly a nearby shot stops counting toward a hexagon's colour
SHOTS_PULL <- 5      # league-average shots added to each hexagon

build_shots <- function(E, RT, prev = "data/cache/events_prev.rds") {
  prep <- function(E) {
    s <- E[shot == TRUE & !is.na(p1) & !is.na(x) & !is.na(y), .(id = p1, x = x - 25, y, v = pts_att, m = as.integer(scoring), zone = shot_zone(type, text, x, y, pts_att, ft))][zone != "heave" & y <= 32]
    s[, z := c(rim = 1L, paint = 2L, short_mid = 2L, long_mid = 3L, corner3 = 4L, above_break3 = 5L)[zone]]
    s[, b := round(pmin(30, sqrt(x^2 + pmax(y, 0)^2)) / 2) * 2]
    s
  }
  s <- prep(E)
  # the league from the same zone and distance, last season included so the far spots have enough shots
  L <- if (file.exists(prev)) rbind(s, prep(readRDS(prev))) else s
  lg <- L[, .(n = .N, xp = mean(m * v)), by = .(z, b)]; zp <- L[, .(xp = mean(m * v)), by = z]
  s <- merge(s, lg, by = c("z", "b")); s[n < 200, xp := zp$xp[match(z, zp$z)]]
  s[, row := floor((y + 6) / 2)][, col := floor((x + 25 + row %% 2) / 2)]
  s[, `:=`(hx = 2 * col - row %% 2 + 0.5 - 25, hy = 2 * row - 5.5)]
  Z <- s[, .(n = .N, m = sum(m)), keyby = z]; stopifnot(nrow(Z) == 5)
  chart <- function(q) {
    h <- q[, .(n = .N, three = mean(v == 3) >= 0.5), by = .(hx, hy)]
    e <- vapply(seq_len(nrow(h)), function(j) {
      w <- exp(-((q$x - h$hx[j])^2 + (q$y - h$hy[j])^2) / (2 * SHOTS_NEAR^2)) * ((q$v == 3) == h$three[j])
      sum(w * (q$m * q$v - q$xp)) / (sum(w) + SHOTS_PULL) }, 0)
    t <- q[, .(n = .N, m = sum(m)), by = z]
    at <- function(k, c) { i <- match(k, t$z); if (is.na(i)) 0L else t[[c]][i] }
    list(n = nrow(q), h = lapply(seq_len(nrow(h)), function(j) c(h$hx[j] * 2, h$hy[j] * 2, h$n[j], round(100 * e[j]))), z = lapply(1:5, function(k) c(at(k, "n"), at(k, "m"))))
  }
  dir <- file.path(CFG$paths$site_dir, "shots"); dir.create(dir, showWarnings = FALSE)
  who <- RT[id %in% s[, .N, by = id][N >= SHOTS_MIN]$id, .(id, tm)]; by_id <- split(s, by = "id")
  for (tt in unique(RT$tm)) {
    ids <- who[tm == tt]$id
    o <- list(fg = round(100 * Z$m / Z$n, 1), sh = round(100 * Z$n / sum(Z$n)), p = setNames(lapply(ids, function(i) chart(by_id[[i]])), ids))
    writeLines(sprintf("(window.NPVSHOTS = window.NPVSHOTS || {}).%s = %s;", tt, toJSON(o, auto_unbox = TRUE, digits = 1)), file.path(dir, paste0(tt, ".js")))
  }
  log_msg(sprintf("Shot charts: %d players, %d shots", nrow(who), nrow(s)))
  invisible(TRUE)
}
