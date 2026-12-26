# 11_publish.R: commit and push docs/ (the public site) when config.yml has publish: true.
# Only docs/ is committed by the daily run; code changes are committed by hand.
publish_site <- function() {
  if (!isTRUE(CFG$publish)) { log_msg("Publish: off (publish: false in config.yml); site built locally only"); return(invisible()) }
  run <- function(...) system2("git", c(...), stdout = TRUE, stderr = TRUE)
  run("add", CFG$paths$site_dir)
  if (!length(run("diff", "--cached", "--name-only"))) { log_msg("Publish: no changes"); return(invisible()) }
  run("commit", "-m", shQuote(sprintf("Daily update %s", format(Sys.Date())), type = if (.Platform$OS.type == "windows") "cmd" else "sh"))
  out <- run("push")
  if (!is.null(attr(out, "status"))) warn_data("Publish: push failed") else log_msg("Publish: committed and pushed the site")
}
