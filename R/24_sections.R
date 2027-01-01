# 24_sections.R: puts the homepage, Playoffs and Rookies around the Season pages in docs/.
#   docs/            the homepage (sections/home)
#   docs/season/     the Season pages, written by R/10_build_site.R, R/17_onoff.R and R/21_shots.R
#   docs/playoffs/   sections/playoffs; its numbers in docs/playoffs/d only change when a playoffs is over
#   docs/rookies/    sections/rookies, rebuilt by hand
# Every night only two small files change: marks.js (the homepage picture) and shared/ids.js (who has a page in each section).
build_sections <- function(R, root = CFG$paths$docs_dir) {
  for (s in c("playoffs", "rookies", "shared")) { dir.create(file.path(root, s), showWarnings = FALSE, recursive = TRUE); f <- setdiff(list.files(file.path("sections", s), full.names = TRUE), "sections/shared/past.js"); file.copy(f, file.path(root, s), overwrite = TRUE) }
  file.copy(file.path("sections/home", c("index.html", "home.js", "home.css")), root, overwrite = TRUE)
  ic <- file.path("site", c("favicon.svg", "favicon-32.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "site.webmanifest", "og.png"))
  file.copy(ic, root, overwrite = TRUE); for (s in c("playoffs", "rookies")) file.copy("site/favicon.svg", file.path(root, s), overwrite = TRUE)
  past <- function(f) sub("^[^{]*\\{", "", paste(readLines(f, encoding = "UTF-8", warn = FALSE), collapse = ""))   # the list with its opening bracket off
  put <- function(f, x) { con <- file(file.path(root, f), "wb"); on.exit(close(con)); writeLines(enc2utf8(x), con, useBytes = TRUE) }
  D <- R[poss >= 250 & is.finite(npv)][order(npv)]
  put("marks.js", paste0('window.MARKSOF={"season":', toJSON(lapply(seq_len(nrow(D)), function(i) list(D$id[i], D$name[i], round(D$npv[i], 1), D$tm[i], round(D$poss[i]))), auto_unbox = TRUE), ",", past("sections/home/past.js")))
  ids <- fromJSON(paste0("{", sub(";\\s*$", "", past("sections/shared/past.js")))); ids$season <- sort(unique(c(ids$season, R$id)), method = "radix")
  put("shared/ids.js", paste0("window.NPVIDS=", toJSON(ids), ";"))
  # version-stamp what changes, so browsers fetch the new files after an update
  v <- format(Sys.time(), "%Y%m%d%H%M%S")
  for (f in c("index.html", "season/index.html", "playoffs/index.html", "rookies/index.html")) { h <- file.path(root, f); x <- readLines(h, encoding = "UTF-8", warn = FALSE)
    put(f, gsub('(href|src)="((\\.\\./)?(shared/(ids|sections|menus)\\.js|shared/sections\\.css|season/styles\\.css|marks\\.js|home\\.js|home\\.css|app\\.js|app\\.css|data\\.js|career\\.js|globe\\.js|rookies\\.css|d/po\\.js))(\\?v=[0-9]+)?"', sprintf('\\1="\\2?v=%s"', v), x)) }
  log_msg(sprintf("Sections: homepage, playoffs and rookies written (%d players on the line)", nrow(D)))
}
