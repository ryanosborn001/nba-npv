# 10_build_site.R: writes the static dashboard into docs/ (GitHub Pages serves that folder).
# Site source lives in site/ (index.html, styles.css, app.js); this step copies it and writes
# docs/data.js with every number the pages show.

build_site <- function(R, credits, box, games, CV = NULL, OWN = NULL, OC = NULL) {
  site <- CFG$paths$site_dir
  dir.create(site, showWarnings = FALSE, recursive = TRUE)
  for (f in list.files("site")) file.copy(file.path("site", f), file.path(site, f), overwrite = TRUE)
  # version-stamp the page's files so browsers fetch the new ones after every update instead of a cached copy
  v <- format(Sys.time(), "%Y%m%d%H%M%S")
  idx <- readLines(file.path(site, "index.html"))
  idx <- gsub('(href|src)="(styles\\.css|npv\\.css|data\\.js|app\\.js)"', sprintf('\\1="\\2?v=%s"', v), idx)
  writeLines(idx, file.path(site, "index.html"))
  M <- attr(R, "meta")
  r1 <- function(x) round(x, 2)

  # event breakdown per 100 possessions (before centring), by part and kind
  P <- R[, .(id, off_poss, def_poss)]
  K <- credits[, .(credit = sum(credit)), by = .(id, part, kind)]
  K <- merge(K, P, by = "id")
  K[, per100 := 100 * credit / ifelse(part == "O", off_poss, def_poss)]
  K <- K[is.finite(per100)]
  brk <- split(K[, .(k = paste0(part, ":", kind), v = r1(per100))], K$id)

  # season box averages
  B <- box[, .(g = .N, min = sum(min, na.rm = TRUE), pts = sum(pts), reb = sum(oreb + dreb), ast = sum(ast),
               stl = sum(stl), blk = sum(blk), tov = sum(tov), oreb = sum(oreb), dreb = sum(dreb)), by = id]

  # trend from daily snapshots
  snaps <- list.files("data/snapshots", full.names = TRUE)
  trend <- if (length(snaps)) rbindlist(lapply(snaps, fread, colClasses = list(character = "id")))[, .(id, date = as.character(date), npv = r1(npv))] else NULL

  players <- lapply(seq_len(nrow(R)), function(i) {
    r <- R[i]; b <- B[id == r$id]
    out <- list(id = r$id, name = r$name, tm = r$tm, g = r$games, poss = round(r$poss), ppg = r1(r$poss_pg),
                oe = r1(r$o_eff), op = r1(r$o_poss), de = r1(r$d_eff), dp = r1(r$d_poss), npv = r1(r$npv),
                oe_g = r1(r$o_eff_pg), op_g = r1(r$o_poss_pg), de_g = r1(r$d_eff_pg), dp_g = r1(r$d_poss_pg), npv_g = r1(r$npv_pg),
                rep = r1(r$npv_repl), rep_g = r1(r$npv_repl_pg))
    if (nrow(b)) out$box <- lapply(b[, .(g, min, pts, reb, oreb, dreb, ast, stl, blk, tov)], function(x) round(x / b$g, 1))
    if (!is.null(CV)) { kc <- CV[id == r$id]
      if (nrow(kc)) {
        out$yr <- if (isTRUE(kc$exp <= 1)) 1L else if (isTRUE(kc$exp == 2)) 2L else NULL
        if (!is.na(kc$salary)) { out$sal <- round(kc$salary); out$sur <- round(kc$surplus) }
        if (!is.na(kc$years_left)) out$yl <- kc$years_left
        if (!is.null(kc$future) && !is.na(kc$future) && nzchar(kc$future)) out$fut <- kc$future
        out$val <- round(kc$value); out$war <- r1(kc$war)
      } }
    if (!is.null(OWN)) { ow <- OWN[id == r$id]; if (nrow(ow)) out$own <- lapply(ow[, -"id"], function(x) round(x, 2)) }
    if (!is.null(OC)) { oc <- OC[id == r$id]; if (nrow(oc)) out$oc <- setNames(lapply(seq_len(nrow(oc)), function(j) round(c(oc$off[j], oc$def[j]), 2)), oc$stat) }
    k <- brk[[r$id]]; if (!is.null(k)) out$brk <- setNames(as.list(k$v), k$k)
    if (!is.null(trend)) { t <- trend[id == r$id]; if (nrow(t) > 1) out$trend <- list(d = t$date, v = t$npv) }
    out
  })
  T <- M$team
  teams <- lapply(seq_len(nrow(T)), function(i) {
    t <- T[i]; tt <- TEAMS[tm == t$tm]
    list(tm = t$tm, city = tt$city, name = tt$name, conf = tt$conf, color = tt$color,
         pred = r1(t$pred), off = r1(t$pred_off), def = r1(t$pred_def))
  })
  meta <- list(updated = format(Sys.time(), "%d %b %Y, %H:%M", tz = CFG$timezone), season = CFG$season_label,
               through = format(max(games[completed == TRUE]$date), "%d %b %Y"),
               games = length(unique(credits$game_id)), replacement = r1(M$replacement), prev_weight = M$prev_weight,
               values = lapply(M$values$V, r1), swing = r1(M$values$swing), home = r1(M$fit$home),
               contract = if (!is.null(CV)) lapply(attr(CV, "meta"), function(x) round(x, 2)),
               warnings = grep("^Points:", RUN$warnings, value = TRUE, invert = TRUE))
  js <- paste0("window.NPV = ", toJSON(list(meta = meta, players = players, teams = teams), auto_unbox = TRUE, null = "null", digits = NA), ";\n")
  writeLines(js, file.path(site, "data.js"))
  log_msg(sprintf("Dashboard: wrote %s/ (%d players, %d teams)", site, length(players), length(teams)))
}
