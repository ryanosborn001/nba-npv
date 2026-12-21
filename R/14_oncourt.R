# 14_oncourt.R: what is behind each factor. A player's adjusted on-court effect on the team-level stats
# that make up each factor (this season, garbage time removed).
#
# Each stat is its own ridge regression on the same design as the factor models (offence five, defence
# five, home court), with no prior and strength chosen by cross-validation over whole games. The offence
# coefficient is his effect on his team's stat; the defence coefficient is his effect on the opponent's.
# These explain the factors and are shown on profiles; they are not added into NPV.
#
#   O-Eff / D-Eff (team / opponent): 2P%, 3P%, rim FG%, rim attempt rate, 3-point attempt rate,
#                                     expected points per shot (shot quality), free-throw trips per chance
#   O-Poss / D-Poss:                  turnover rate, live-ball (stolen) turnover rate, offensive rebound %

oncourt_stats <- function(E, C) {
  CC <- C[garbage == FALSE & end_type != "unrecorded"]
  home_of <- CC[, .(home = home[1]), by = game_id]

  # shot rows with the shooting team's five as offence
  S <- merge(E[!is.na(chance) & shot == TRUE & !grepl("Heave", type)], CC[, .(game_id, chance)], by = c("game_id", "chance"))
  A <- as.matrix(S[, paste0("a", 1:5), with = FALSE]); B <- as.matrix(S[, paste0("b", 1:5), with = FALSE])
  isA <- S$tm == S$side_a
  O <- A; O[!isA, ] <- B[!isA, ]; D <- B; D[!isA, ] <- A[!isA, ]
  for (i in 1:5) { set(S, j = paste0("o", i), value = O[, i]); set(S, j = paste0("d", i), value = D[, i]) }
  S <- merge(S, home_of, by = "game_id")
  S[, home_off := as.numeric(tm == home)]
  S[, zone := shot_zone(type, text, x, y, pts_att, rep(FALSE, .N))]
  S[, pts := fifelse(scoring, pts_att, 0L)]
  xv <- S[, .(xv = mean(pts)), by = zone]; S[, xq := xv$xv[match(zone, xv$zone)]]
  S[, make := as.numeric(scoring)]

  # chance rows (already offence / defence) and rebound rows (missed shots that were rebounded)
  CH <- CC[, .(game_id, o1, o2, o3, o4, o5, d1, d2, d3, d4, d5, home_off = as.numeric(off == home),
               tov = as.numeric(end_type %in% c("tov_live", "tov_dead")), live = as.numeric(end_type == "tov_live"),
               sc = end_type %in% c("make", "miss_dreb", "miss_oreb"))]
  ft_ch <- E[!is.na(chance) & ft == TRUE & !grepl("Technical", type), .(ft = 1), by = .(game_id, chance)]
  SC <- merge(CC[end_type %in% c("make", "miss_dreb", "miss_oreb")], ft_ch, by = c("game_id", "chance"), all.x = TRUE)
  SC[, `:=`(ftrip = fcoalesce(ft, 0), home_off = as.numeric(off == home))]
  RB <- CC[end_type %in% c("miss_dreb", "miss_oreb")][, `:=`(oreb = as.numeric(end_type == "miss_oreb"), home_off = as.numeric(off == home))]

  specs <- list(
    list(k = "fg2",   rows = S[pts_att == 2], y = "make", unit = 100, label = "2P%"),
    list(k = "fg3",   rows = S[pts_att == 3], y = "make", unit = 100, label = "3P%"),
    list(k = "rimpct", rows = S[zone == "rim"], y = "make", unit = 100, label = "Rim FG%"),
    list(k = "rimrate", rows = S[, rim := as.numeric(zone == "rim")], y = "rim", unit = 100, label = "Rim attempt rate"),
    list(k = "threerate", rows = S[, three := as.numeric(pts_att == 3)], y = "three", unit = 100, label = "3-point attempt rate"),
    list(k = "xq",    rows = S, y = "xq", unit = 100, label = "Shot quality (expected points per 100 shots)"),
    list(k = "ftr",   rows = SC, y = "ftrip", unit = 100, label = "Free-throw trips per 100 chances"),
    list(k = "tov",   rows = CH, y = "tov", unit = 100, label = "Turnover rate"),
    list(k = "live",  rows = CH, y = "live", unit = 100, label = "Stolen (live-ball) turnover rate"),
    list(k = "oreb",  rows = RB, y = "oreb", unit = 100, label = "Offensive rebound %"))

  players <- sort(unique(na.omit(as.vector(as.matrix(CC[, c(paste0("o", 1:5), paste0("d", 1:5)), with = FALSE])))))
  np <- length(players)
  res <- lapply(specs, function(sp) {
    R <- sp$rows; y <- R[[sp$y]]
    X <- design(R, players)
    set.seed(2027); g <- unique(R$game_id)
    fold <- setNames(sample(rep(1:5, length.out = length(g))), g)[R$game_id]
    pf <- c(rep(1, 2 * np), 0)
    lam <- cv.glmnet(X, y, alpha = 0, foldid = fold, penalty.factor = pf, standardize = FALSE, nlambda = 15)$lambda.min
    b <- as.vector(coef(glmnet(X, y, alpha = 0, lambda = lam, penalty.factor = pf, standardize = FALSE)))[-1]
    data.table(id = players, stat = sp$k, off = sp$unit * b[1:np], def = sp$unit * b[np + 1:np], lg = sp$unit * mean(y))
  })
  out <- rbindlist(res)
  attr(out, "labels") <- setNames(vapply(specs, `[[`, "", "label"), vapply(specs, `[[`, "", "k"))
  out
}
