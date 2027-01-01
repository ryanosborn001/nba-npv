# 06_eff.R: the lineup (on/off) models behind all four parts of NPV.
#
# Every part is estimated the same way: a ridge regression on who was on court for both teams,
# so a player is judged on what happens with him on the floor compared with off it, adjusted for
# the strength of his teammates and opponents. Each player is shrunk toward a prior, not toward 0.
#
#   Eff parts: one row per shot chance (ends in a shot or free-throw trip). Target = points minus
#              what an average team scores from a chance that started the same way.
#              Defence target treats opponents' free throws as luck and half of their 3-point shooting.
#   Poss parts: one row per chance (all of them). Target = the chance-value the offence won or lost
#              through the way the chance ended: a turnover (chance lost plus what the opponent gets
#              from it), an offensive rebound won, or a defensive rebound conceded (each valued by how
#              unexpected it was). The player's own event credits (05_poss.R) go into his prior, so his
#              turnovers and rebounds count only as far as his lineups' results back them up.
#
# The Poss part is fitted as two models, turnovers (lost, forced, stolen, charges) and rebounds (offensive won,
# defensive won or conceded), each with its own strength, and added together.
# Every model is fitted on this season's chances plus last season's at PREV_W weight.
#
# Each model runs in three steps:
#   1. a light-shrinkage fit with no prior (estimates that aren't flattened toward 0)
#   2. a prior: those estimates regressed (weighted by chances) on box rates, usage and ESPN position
#      (guard / forward / centre), so each player is pulled toward what players of his role and
#      statistical profile are worth, not toward the league average
#   3. the final fit shrinking toward that prior, with strength chosen by cross-validation over whole games
#      The weaker player of a heavily overlapping pair is pulled harder toward his prior (pair_penalty()).
#   3b. same start for every position (1 Jan 2027, D-Eff only): guards, forwards and centres each begin from the same average, all four
#      factors together (even_start()). Without it centres began about 1.4 points higher on D-Eff, mostly for blocks. Tested on 29 seasons:
#      as accurate on the next season, and centres rated too high by 0.2 instead of 0.6. A player's blocks still set him apart from others at his position.
#   4. spread: only matters if FINAL_MULT is above 1, when each side is widened back to the spread of the plain
#      cross-validated fit (spread_factor()). At 1 it changes nothing. Ratings are not fitted to team net ratings.

suppressPackageStartupMessages({ library(glmnet); library(Matrix) })

# Weights set 23 Dec 2026 by a same-season backtest: rate players on part of a season, then check the ratings against that season's
# other games (168 combinations, 2018-19 to 2025-26). PRIOR_MULT .7 beat .4 in 7 of 8 seasons with a third of the games known and
# in 8 of 8 with 80% known, and separated teammates better: the profile is this season's box score, so it is this season's evidence.
# PREV_W .6 was a little more accurate still, but made last season a quarter of a December rating; .2 keeps it to about 9%
# (3% by the end). PREV_W 0 was clearly worse in December: teammates can't be told apart.
STAGE1_MULT <- 0.05          # step 1 uses a twentieth of the cross-validated penalty
FINAL_MULT <- 0.7            # step 3 strength relative to cross-validated: below 1 = lineup results move a player further from his prior
FINAL_MULT_DEF <- 0.7
PRIOR_MULT <- 0.7            # how far the box-score profile moves a player's prior from average (1 = as far as it was fitted)
PREV_DISCOUNT <- 0.5         # a possession last season counts half as much as one this season
PREV_MAX <- 0.3              # most weight last season can have in a prior (player with no minutes yet)
PREV_OFF <- 600              # possessions this season at which last season drops out of the prior entirely
PAIR_FLOOR <- 0.3            # share of a player's possessions with one stronger teammate before extra pull starts
PAIR_MAX <- 3                # most extra pull (penalty multiple) for a player always on court with a stronger teammate
SHOT_K <- 800                # true-shot attempts before a player's shooting above expectation counts half
PRIOR_K <- 1000              # possessions before the box-score prior counts half; the rest is replacement level
REPL_PRIOR_POSS <- 400       # replacement level = what players under this many possessions are worth
THREE_LUCK <- 0.5            # share of opponents' 3-point shooting above/below league rate treated as luck (D-Eff)
PREV_W <- 0.2                # a last-season chance counts a fifth of one this season in the lineup regressions. Last
                             # season's lineups had different teammates, which is what lets the model separate
                             # players who share the floor now. For a regular, this season is about 65% of
                             # the data in late December and over 80% by April.

eff_rows <- function(C, E, Esc) {
  S <- C[garbage == FALSE & end_type %in% c("make", "miss_dreb", "miss_oreb")]
  sh <- E[!is.na(chance) & (ft | shot) & !grepl("Technical", type),
          .(fta = sum(ft), ftm = sum(ft & scoring), fg3a = sum(shot & pts_att == 3), fg3m = sum(shot & pts_att == 3 & scoring)),
          by = .(game_id, chance)]
  S <- merge(S, sh, by = c("game_id", "chance"), all.x = TRUE)
  for (k in c("fta", "ftm", "fg3a", "fg3m")) set(S, which(is.na(S[[k]])), k, 0)
  lg_ft <- sum(S$ftm) / sum(S$fta); lg_3 <- sum(S$fg3m) / sum(S$fg3a)
  e <- Esc[S$start_type]; e[is.na(e)] <- mean(S$pts)
  S[, y_off := pts - e]
  S[, y_def := y_off - (ftm - lg_ft * fta) - THREE_LUCK * 3 * (fg3m - lg_3 * fg3a)]
  S[, home_off := as.numeric(off == home)]
  attr(S, "lg") <- c(ft = lg_ft, three = lg_3)
  S
}

# per-chance possession value for the offence, from the event credits (offence gains minus defence gains)
poss_rows <- function(C, cr) {
  S <- C[garbage == FALSE & end_type != "unrecorded"]
  TK <- c("turnover", "steal", "charge_drawn", "forced_turnover")
  y <- cr[!is.na(chance), .(y = sum(credit * fifelse(part == "O", 1, -1)),
                            y_tov = sum((kind %in% TK) * credit * fifelse(part == "O", 1, -1))), by = .(game_id, chance)]
  S <- merge(S, y, by = c("game_id", "chance"), all.x = TRUE)
  S[is.na(y), `:=`(y = 0, y_tov = 0)]
  S[, y_reb := y - y_tov]
  S[, home_off := as.numeric(off == home)]
  S
}

design <- function(S, players) {
  n <- nrow(S); np <- length(players)
  oi <- as.vector(as.matrix(S[, paste0("o", 1:5), with = FALSE]))
  di <- as.vector(as.matrix(S[, paste0("d", 1:5), with = FALSE]))
  rows <- rep(seq_len(n), 5)
  sparseMatrix(i = c(rows, rows, seq_len(n)),
               j = c(match(oi, players), np + match(di, players), rep(2 * np + 1, n)),
               x = c(rep(1, 5 * n), rep(1, 5 * n), S$home_off), dims = c(n, 2 * np + 1))
}

# Shooting from the play-by-play (non-garbage): each attempt's expected value from its zone
# (rim, other two, three, free throw: league points per attempt), so a player's scoring splits into
#   profile:  how good his shot mix is (expected points per true-shot attempt above league average)
#   shooting: how far his makes beat that expectation, which is mostly luck in small samples, so it is
#             pulled toward 0 until about SHOT_K true-shot attempts
# plus the points his assists created. (Opponents' rim shooting with him on court was tried as a defence
# input and dropped: all five defenders share it, so it handed team defence to everyone.)
# Shot zones from the play text's distance (or the court coordinates when the text has none):
# restricted area, rest of the paint, short and long midrange, corner and above-the-break threes, heaves.
shot_zone <- function(type, text, x, y, pts_att, ft) {
  feet <- suppressWarnings(as.numeric(sub(".*?([0-9]+)-foot.*", "\\1", ifelse(grepl("[0-9]+-foot", text), text, NA))))
  feet <- fifelse(is.na(feet), sqrt((x - 25)^2 + pmax(y, 0)^2), feet)
  rimtype <- grepl("Layup|Dunk|Tip|Putback|Alley Oop|Finger Roll", type)
  fcase(ft, "free_throw",
        grepl("Heave", type) | (!is.na(feet) & feet >= 40), "heave",
        pts_att == 3 & !is.na(x) & abs(x - 25) >= 21 & !is.na(y) & y <= 8, "corner3",
        pts_att == 3, "above_break3",
        (!is.na(feet) & feet <= 4) | (is.na(feet) & rimtype), "rim",
        !is.na(feet) & feet <= 9, "paint",
        !is.na(feet) & feet <= 15, "short_mid",
        default = "long_mid")
}

shot_features <- function(E, C) {
  CC <- C[garbage == FALSE, .(game_id, chance)]
  S <- merge(E[!is.na(chance) & (shot | ft) & !grepl("Technical", type)], CC,
             by = c("game_id", "chance"))
  S[, zone := shot_zone(type, text, x, y, pts_att, ft)]
  S[, pts := fifelse(scoring, fifelse(ft, 1L, pts_att), 0L)]
  lg <- S[, .(xv = mean(pts)), by = zone]
  S[, xpts := lg$xv[match(zone, lg$zone)]]
  sh <- S[!is.na(p1), .(tsa = sum(!ft) + 0.44 * sum(ft), sh_pts = sum(pts), xpts = sum(xpts),
                        a2 = sum(shot & pts_att == 2), d2 = sum((shot & pts_att == 2) * (pts - xpts)),
                        a3 = sum(shot & pts_att == 3), d3 = sum((shot & pts_att == 3) * (pts - xpts)),
                        sfta = sum(ft), sftm = sum(ft & scoring)), by = .(id = p1)]
  ast <- S[shot & scoring & !is.na(p2) & grepl("assists", text), .(ast_pts = sum(pts)), by = .(id = p2)]
  out <- merge(sh, ast, by = "id", all = TRUE)
  for (k in setdiff(names(out), "id")) set(out, which(is.na(out[[k]])), k, 0)
  attr(out, "lg") <- list(zone = setNames(lg$xv, lg$zone), ppt = sum(sh$sh_pts) / sum(sh$tsa),
                          ft = sum(sh$sftm) / sum(sh$sfta))
  out
}

# On-court opportunity counts (non-garbage), so a player's rebounds, blocks and turnovers become rates
# of the chances he had, not totals:
#   tm_miss  team missed shots while he's on offence (offensive-rebound chances)
#   opp_miss opponent missed shots while he's on defence (defensive-rebound chances)
#   opp_2pa  opponent two-point attempts while he's on defence (block chances)
oncourt_counts <- function(E, C) {
  CC <- C[garbage == FALSE, .(game_id, chance)]
  S <- merge(E[!is.na(chance) & shot == TRUE], CC, by = c("game_id", "chance"))
  A <- as.matrix(S[, paste0("a", 1:5), with = FALSE]); B <- as.matrix(S[, paste0("b", 1:5), with = FALSE])
  isA <- S$tm == S$side_a
  O <- A; O[!isA, ] <- B[!isA, ]; D <- B; D[!isA, ] <- A[!isA, ]
  miss <- !S$scoring; two <- S$pts_att == 2
  cnt <- function(M, w) { d <- data.table(id = as.vector(M), w = rep(w, 5))[!is.na(id)]; d[, .(n = sum(w)), by = id] }
  out <- Reduce(function(a, b) merge(a, b, by = "id", all = TRUE),
                list(setnames(cnt(O, miss), "n", "tm_miss"), setnames(cnt(D, miss), "n", "opp_miss"),
                     setnames(cnt(D, two), "n", "opp_2pa")))
  for (k in names(out)[-1]) set(out, which(is.na(out[[k]])), k, 0)
  out
}

# per-100 rates (small samples pulled toward the league rate), shooting, ball security, usage and
# position for each player
player_features <- function(box, P, cr, E, C) {
  B <- box[, lapply(.SD, sum, na.rm = TRUE), by = id,
           .SDcols = c("pts", "fga", "fg3a", "fta", "ast", "tov", "oreb", "dreb", "stl", "blk", "pf")]
  B <- merge(B, P, by = "id")
  poss <- (fcoalesce(as.numeric(B$off_poss), 0) + fcoalesce(as.numeric(B$def_poss), 0)) / 2
  k0 <- 200
  # ball security: turnovers per use (shot, free-throw trip or turnover) against what is normal at his usage,
  # since turnovers rise with the share of plays a player runs
  uses <- B$fga + 0.44 * B$fta + B$tov; usg_share <- uses / pmax(poss, 1)
  ok <- uses >= 50
  tm <- lm(I(tov / uses) ~ usg_share, data = data.frame(tov = B$tov, uses = uses, usg_share = usg_share)[ok, ],
           weights = uses[ok])
  exp_tov <- pmax(0, predict(tm, data.frame(usg_share = usg_share))) * uses
  ball_sec <- 100 * (exp_tov - B$tov) / (poss + 300)
  for (k in setdiff(names(B), c("id", "off_poss", "def_poss", "games"))) {
    lg <- sum(B[[k]]) / sum(poss)
    set(B, j = k, value = 100 * (B[[k]] + k0 * lg) / (poss + k0))
  }
  B[, `:=`(poss = poss, ball_sec = ball_sec, trust = poss / pmax(games, 1))]
  B[, usg := fga + 0.44 * fta + tov]
  # shooting
  SF <- shot_features(E, C); L <- attr(SF, "lg")
  B <- merge(B, SF, by = "id", all.x = TRUE)
  for (k in names(SF)[-1]) set(B, which(is.na(B[[k]])), k, 0)
  B[, profile  := 100 * (xpts - L$ppt * tsa) / (poss + k0)]
  B[, shooting := 100 * (sh_pts - xpts) / (poss + k0) * tsa / (tsa + SHOT_K)]
  # one scoring-efficiency value with a single weight: profile counts in full, shooting above expectation
  # only as far as his attempts make it believable (his own makes are in the lineup target, so a free
  # weight would lean on them)
  B[, ts_value := profile + shooting]
  lg_ast <- sum(B$ast_pts) / sum(B$poss)
  B[, ast_pts := 100 * (ast_pts + k0 * lg_ast) / (poss + k0)]
  # O-Eff shooting split by kind, each counted as far as his attempts make it believable:
  # 2P and 3P makes above what his shot zones expect, free throws above the league rate, and how often he
  # gets to the line (free-throw trips drawn)
  B[, fg2_x := 100 * d2 / (poss + k0) * a2 / (a2 + 300)]
  B[, fg3_x := 100 * d3 / (poss + k0) * a3 / (a3 + 500)]
  B[, ft_x  := 100 * (sftm - L$ft * sfta) / (poss + k0) * sfta / (sfta + 150)]
  lg_ftr <- sum(B$sfta) / sum(B$poss)
  B[, ftr := 100 * (0.44 * sfta + k0 * 0.44 * lg_ftr) / (poss + k0)]
  # rates of the chances he had on court
  OC <- oncourt_counts(E, C)
  B <- merge(B, OC, by = "id", all.x = TRUE)
  for (k in names(OC)[-1]) set(B, which(is.na(B[[k]])), k, 0)
  ev <- E[!is.na(p1)]
  own <- merge(merge(ev[type %in% c("Offensive Rebound"), .(oreb_n = .N), by = .(id = p1)],
                     ev[type %in% c("Defensive Rebound"), .(dreb_n = .N), by = .(id = p1)], by = "id", all = TRUE),
               merge(ev[grepl(" blocks ", text) & !is.na(p2), .(blk_n = .N), by = .(id = p2)],
                     merge(ev[grepl("Turnover", type) & grepl("steals", text), .(live_tov_n = .N), by = .(id = p1)],
                           merge(ev[type %in% c("Offensive Foul Turnover", "Offensive Charge"), .(off_foul_n = .N), by = .(id = p1)],
                                 ev[type == "Shooting Foul", .(sfoul_n = .N), by = .(id = p1)], by = "id", all = TRUE),
                           by = "id", all = TRUE), by = "id", all = TRUE), by = "id", all = TRUE)
  B <- merge(B, own, by = "id", all.x = TRUE)
  for (k in names(own)[-1]) set(B, which(is.na(B[[k]])), k, 0)
  rate <- function(n, d, k = 100) { lg <- sum(n) / sum(d); 100 * (n + k * lg) / (d + k) }
  B[, oreb_pct := rate(oreb_n, tm_miss)]          # his offensive rebounds per team miss while on court
  B[, dreb_pct := rate(dreb_n, opp_miss)]         # his defensive rebounds per opponent miss while on court
  B[, blk_pct  := rate(blk_n, opp_2pa)]           # his blocks per opponent two-point attempt
  B[, live_tov := rate(live_tov_n, pmax(poss, 1), 300)]   # his turnovers that were steals, per 100 possessions
  B[, off_foul := rate(off_foul_n, pmax(poss, 1), 300)]   # his offensive fouls and charges, per 100 possessions
  B[, sfoul    := rate(sfoul_n, pmax(poss, 1), 300)]      # shooting fouls he commits, per 100 possessions
  pos <- box[order(game_id)][!is.na(pos), .(pos = last(pos)), by = id]
  B <- merge(B, pos, by = "id", all.x = TRUE)
  B[, `:=`(pos_g = as.numeric(pos %in% c("G", "PG", "SG")), pos_c = as.numeric(pos %in% "C"))]
  # the player's own event credits per 100 of his possessions (prior inputs for the Poss parts)
  ch <- cr[, .(credit = sum(credit)), by = .(id, k = paste0(part, "_", kind))]
  ch <- dcast(ch, id ~ k, value.var = "credit", fill = 0)
  B <- merge(B, ch, by = "id", all.x = TRUE)
  for (k in grep("^[OD]_", names(B), value = TRUE)) {
    n <- fcoalesce(as.numeric(if (startsWith(k, "O_")) B$off_poss else B$def_poss), 0)
    set(B, j = k, value = 100 * fcoalesce(B[[k]], 0) / (n + 100))     # +100: small samples toward 0
  }
  attr(B, "tov_model") <- coef(tm)
  B[]
}

cv_lambda <- function(X, y, prior, foldid, pf, w = rep(1, nrow(X))) {
  cv.glmnet(X, y, offset = as.vector(X %*% prior), alpha = 0, foldid = foldid, penalty.factor = pf, weights = w,
            standardize = FALSE, intercept = TRUE, nlambda = 40)$lambda.min
}
ridge <- function(X, y, prior, pf, lambda, w = rep(1, nrow(X))) {
  f <- glmnet(X, y, offset = as.vector(X %*% prior), alpha = 0, lambda = lambda, penalty.factor = pf, weights = w,
              standardize = FALSE, intercept = TRUE)
  prior + as.vector(coef(f))[-1]
}

# Extra pull toward the prior for a player who shares most of his minutes with a stronger teammate.
# When two players are nearly always on together the data can't tell them apart, and whatever the pair
# does well together would otherwise be split between them. The weaker player of the pair (lower prior on
# that end) is pulled harder toward his own prior, so the pair's extra goes to the stronger player. The
# pull grows with the share of his possessions spent with that teammate, from 1x at PAIR_FLOOR to PAIR_MAX
# when always together; it pulls toward his prior (box score and last season), never toward 0.
pair_penalty <- function(S, side, players, strength) {
  M <- as.matrix(S[, paste0(side, 1:5), with = FALSE])
  L <- data.table(row = rep(seq_len(nrow(M)), 5), id = as.vector(M))[!is.na(id)]
  n <- L[, .(n = .N), by = id]
  P <- L[L, on = "row", allow.cartesian = TRUE, nomatch = 0][id != i.id, .(both = .N), by = .(id, mate = i.id)]
  P <- merge(P, n, by = "id")[, share := both / n]
  st <- setNames(strength, players)
  P <- P[st[mate] > st[id]]
  top <- P[, .(share = max(share)), by = id]
  sh <- fcoalesce(top$share[match(players, top$id)], 0)
  list(pf = 1 + (PAIR_MAX - 1) * pmax(0, sh - PAIR_FLOOR) / (1 - PAIR_FLOOR), share = sh)
}

# one lineup model: y_off drives the offence columns, y_def the defence columns (same y for Poss)
# Sp / yp_*: last season's rows (weighted PREV_W); when given, last season's ratings are not also blended into the prior
# Spread multiplier for one side: ratio of regulars' spread at the cross-validated strength to the
# spread at the final (firmer) strength, applied around their possession-weighted average.
SPREAD_MIN_N <- 600          # rows on court (about possessions) to count as a regular for measuring spread
spread_factor <- function(X, y, prior, pf, lam_cv, wts, b, n, idx) {
  b_cv <- ridge(X, y, prior, pf, lam_cv, wts)[idx]
  reg <- n >= SPREAD_MIN_N
  wsd <- function(x) { m <- weighted.mean(x[reg], n[reg]); sqrt(weighted.mean((x[reg] - m)^2, n[reg])) }
  k <- max(1, wsd(b_cv) / wsd(b))
  m <- weighted.mean(b[reg], n[reg])
  list(b = m + k * (b - m), k = k)
}

# fix: for recent-game windows, each player's season rating (raw units: id, o, d) replaces the box prior;
#   the window's lineups then move him from there at the plain cross-validated strength, with no spread step.
KEEP <- new.env()
# what to take off each player's D-Eff start (points per 100): his position's average start over all four factors.
# players, po, pd, no, nd: the eff model's players, starts (points per 100) and rows; POS: id, pos (G, F or C as shown on the site); POSS: the Poss model's starts
even_start <- function(players, po, pd, no, nd, POS, POSS) {
  g <- POS$pos[match(players, POS$id)]; g[is.na(g)] <- "F"; q <- POS$pos[match(POSS$id, POS$id)]; q[is.na(q)] <- "F"
  lev <- sapply(c(G = "G", F = "F", C = "C"), function(k) { i <- g == k; j <- q == k; weighted.mean(po[i], no[i]) + weighted.mean(pd[i], nd[i]) + POSS[j, weighted.mean(o, n_off) + weighted.mean(d, n_def)] })
  lev[!is.finite(lev)] <- 0; unname(lev[g])
}
lineup_model <- function(S, y_off, y_def, F, f_off, f_def, scale, label, same_y = FALSE, prev = NULL, Sp = NULL, yp_off = NULL, yp_def = NULL, fix = NULL, even = NULL) {
  ncur <- nrow(S)
  if (!is.null(Sp) && PREV_W > 0) {
    cols <- c("game_id", paste0("o", 1:5), paste0("d", 1:5), "home_off")
    S <- rbind(S[, ..cols], Sp[, ..cols]); y_off <- c(y_off, yp_off); y_def <- c(y_def, yp_def); prev <- NULL
  }
  wts <- c(rep(1, ncur), rep(PREV_W, nrow(S) - ncur)); cur <- seq_len(nrow(S)) <= ncur
  players <- sort(unique(na.omit(c(as.vector(as.matrix(S[, paste0("o", 1:5), with = FALSE])),
                                   as.vector(as.matrix(S[, paste0("d", 1:5), with = FALSE]))))))
  np <- length(players); X <- design(S, players)
  games <- unique(S$game_id); set.seed(2027)
  foldid <- setNames(sample(rep(1:5, length.out = length(games))), games)[S$game_id]
  Sc <- S[cur]
  pf <- c(rep(1, 2 * np), 0); zero <- rep(0, 2 * np + 1)
  n_off <- tabulate(match(as.vector(as.matrix(Sc[, paste0("o", 1:5), with = FALSE])), players), np)
  n_def <- tabulate(match(as.vector(as.matrix(Sc[, paste0("d", 1:5), with = FALSE])), players), np)

  # 1. light-shrinkage fit, no prior
  lam0 <- cv_lambda(X, y_off, zero, foldid, pf, wts)
  b_off <- ridge(X, y_off, zero, pf, lam0 * STAGE1_MULT, wts)
  b_def <- if (same_y) b_off else ridge(X, y_def, zero, pf, lam0 * STAGE1_MULT, wts)
  est <- data.table(id = players, o0 = b_off[1:np], d0 = -b_def[np + 1:np], n_off = n_off, n_def = n_def)

  # 2. prior from role and box profile
  D <- merge(est, F, by = "id")
  fo <- lm(f_off, data = D, weights = n_off); fd <- lm(f_def, data = D, weights = n_def)
  pr <- data.table(id = D$id, po = predict(fo, D), pd = predict(fd, D))[match(players, id)]
  pr[is.na(po), po := 0][is.na(pd), pd := 0]
  # the box-score prior earns trust with possessions; until then a player is assumed replacement level,
  # measured as what this season's low-possession players have actually been worth in the lineup data
  pp <- F$poss[match(players, F$id)]; pp[is.na(pp)] <- 0
  low <- pp < REPL_PRIOR_POSS & pp > 0
  repl_o <- weighted.mean(est$o0[low], est$n_off[low]); repl_d <- weighted.mean(est$d0[low], est$n_def[low])
  w <- pp^2 / (pp^2 + PRIOR_K^2)      # ~7% at 270 possessions, 50% at 1,000, 80% at 2,000
  mo <- weighted.mean(pr$po, n_off); md <- weighted.mean(pr$pd, n_def)
  pr[, `:=`(po = mo + PRIOR_MULT * (po - mo), pd = md + PRIOR_MULT * (pd - md))]
  pr[, `:=`(po = w * po + (1 - w) * repl_o, pd = w * pd + (1 - w) * repl_d)]
  # last season's lineup ratings (where he has them): more seasons means more minutes apart from this
  # season's teammates. Worth PREV_DISCOUNT of a possession each, fading as this season's minutes grow.
  v <- rep(0, np)
  if (!is.null(prev)) {
    m <- match(players, prev$id); has <- !is.na(m)
    dpp <- PREV_DISCOUNT * fcoalesce(prev$n[m], 0)
    # this season comes first: last season only nudges players who have barely played this season.
    # At most PREV_MAX of the prior (for a player with a full last season and no minutes yet), falling to
    # 0 by PREV_OFF possessions this season, so a regular is rated on this season alone.
    v <- PREV_MAX * pmin(1, dpp / 1000) * pmax(0, 1 - pp / PREV_OFF)^2
    pr[has, `:=`(po = (1 - v[has]) * po + v[has] * prev$o_raw[m[has]],
                 pd = (1 - v[has]) * pd + v[has] * prev$d_raw[m[has]])]
  }
  if (!is.null(fix)) {
    m <- match(players, fix$id); has <- !is.na(m)
    pr[has, `:=`(po = fix$o[m[has]], pd = fix$d[m[has]])]
  }
  prior <- c(pr$po, -pr$pd, 0)
  # the weaker half of a heavily overlapping pair is pulled harder toward his prior
  pen_o <- pair_penalty(Sc, "o", players, pr$po); pen_d <- pair_penalty(Sc, "d", players, pr$pd)
  pf <- c(pen_o$pf, pen_d$pf, 0)

  # 3. final fit toward the prior, cross-validated strength
  fm <- if (is.null(fix)) FINAL_MULT else RECENT_MULT; fmd <- if (is.null(fix)) FINAL_MULT_DEF else RECENT_MULT
  lam <- cv_lambda(X, y_off, prior, foldid, pf, wts) * fm
  lam_d <- if (same_y) lam else cv_lambda(X, y_def, prior, foldid, pf, wts) * fmd
  b_off <- ridge(X, y_off, prior, pf, lam, wts)
  # 3b. same start for every position: the strengths above stay as they were
  prior_d <- prior; down <- rep(0, np)
  if (!is.null(even) && is.null(fix)) { u <- 100 * scale; down <- even_start(players, u * pr$po, u * pr$pd, n_off, n_def, even$pos, even$poss) / u; pr[, pd := pd - down]; prior_d <- c(pr$po, -pr$pd, 0) }
  b_def <- if (same_y) b_off else ridge(X, y_def, prior_d, pf, lam_d, wts)

  # 4. spread. The firm pull (FINAL_MULT x) keeps the ordering honest but squeezes everyone toward their
  #    prior. Refit at the plain cross-validated strength (the one that best predicts unseen games) and
  #    widen each side so regulars' ratings have that fit's spread. One multiplier per side, around the
  #    average: the order of players within a part doesn't change. Nothing is fitted to team results.
  so <- if (!is.null(fix)) list(b = b_off[1:np], k = 1) else spread_factor(X, y_off, prior, pf, lam / FINAL_MULT, wts, b_off[1:np], n_off, 1:np)
  sd_ <- if (!is.null(fix)) list(b = b_def[np + 1:np], k = 1)
         else if (same_y) spread_factor(X, y_off, prior, pf, lam / FINAL_MULT, wts, b_off[np + 1:np], n_def, np + 1:np)
         else spread_factor(X, y_def, prior_d, pf, lam_d / FINAL_MULT_DEF, wts, b_def[np + 1:np], n_def, np + 1:np)
  b_off[1:np] <- so$b; b_def[np + 1:np] <- sd_$b
  # kept for R/22_elements.R, which splits each factor into its pieces with exactly these settings
  if (is.null(fix)) KEEP[[label]] <- list(X = X, wts = wts, np = np, players = players, D = D, f_off = f_off, f_def = f_def, n_off = n_off, n_def = n_def, low = low, w = w,
                                          pf = pf, lam0 = lam0, lam = lam, lam_d = lam_d, ks = c(so$k, sd_$k), scale = scale, down = down)
  out <- data.table(id = players, o = 100 * scale * b_off[1:np], d = -100 * scale * b_def[np + 1:np],
                    o_prior = 100 * scale * pr$po, d_prior = 100 * scale * pr$pd,
                    o_raw = b_off[1:np], d_raw = -b_def[np + 1:np], n_off = n_off, n_def = n_def,
                    prev_w = v, pair_o = pen_o$share, pair_d = pen_d$share, pf_o = pen_o$pf, pf_d = pen_d$pf)
  attr(out, "fit") <- list(label = label, spread = c(off = so$k, def = sd_$k), lambda = lam, lambda_def = lam_d, lambda0 = lam0,
                           home = 100 * scale * b_off[2 * np + 1],
                           repl_prior = 100 * scale * c(off = repl_o, def = repl_d), coef_off = coef(fo), coef_def = coef(fd),
                           r2_off = summary(fo)$r.squared, r2_def = summary(fd)$r.squared, n_rows = ncur)
  out
}

centre <- function(out, P) {
  out <- merge(out, P[, .(id, off_poss, def_poss)], by = "id", all.x = TRUE)
  wo <- fcoalesce(as.numeric(out$off_poss), 0); wd <- fcoalesce(as.numeric(out$def_poss), 0)
  out[, `:=`(o = o - weighted.mean(o, wo), d = d - weighted.mean(d, wd))]
  out[, c("off_poss", "def_poss") := NULL][]
}

# Priors: each factor's starting estimate uses only stats that belong to that factor, as rates of the
# chances the player had (V2). The lineup regression then decides how far his on-court results back them up.
# O-Eff: shot quality from his shot zones, 2P / 3P makes above those zones' expectation, free-throw
#        accuracy and trips drawn, points created by assists, usage.
OFF_BOX  <- o0 ~ profile + fg2_x + fg3_x + ft_x + ftr + ast_pts + usg + pos_g + pos_c
# D-Eff: blocks per opponent two-point attempt, shooting fouls committed, how much his coach plays him.
DEF_BOX  <- d0 ~ blk_pct + sfoul + trust + pos_g + pos_c
# O-Poss: ball security for his usage, live-ball turnovers, offensive fouls, offensive rebound %, assists.
OFF_POSS <- o0 ~ ball_sec + live_tov + off_foul + oreb_pct + ast + usg + pos_g + pos_c
# D-Poss: defensive rebound %, steals, blocks his team recovers, how much his coach plays him.
DEF_POSS <- d0 ~ dreb_pct + stl + D_block_recovered + trust + pos_g + pos_c

# V1 priors, kept for comparison
OFF_BOX_V1  <- o0 ~ ts_value + ast_pts + usg + oreb + pos_g + pos_c
DEF_BOX_V1  <- d0 ~ dreb + stl + blk + pf + oreb + trust + pos_g + pos_c
OFF_POSS_V1 <- o0 ~ ball_sec + usg + O_off_rebound + ast + pos_g + pos_c
DEF_POSS_V1 <- d0 ~ D_steal + D_def_rebound + D_block_recovered + dreb + stl + blk + pf + trust + pos_g + pos_c

eff_table <- function(C, E, box, P, Esc, cr, prev = NULL, PREV = NULL, F = NULL, fix = NULL, even = NULL) {
  if (is.null(F)) F <- player_features(box, P, cr, E, C)
  S <- eff_rows(C, E, Esc)
  sc_per_poss <- nrow(S) / sum(C$garbage == FALSE & C$start_type != "oreb")
  Sp <- if (!is.null(PREV)) PREV$eff else NULL
  m <- lineup_model(S, S$y_off, S$y_def, F, OFF_BOX, DEF_BOX, sc_per_poss, "eff", prev = prev,
                    Sp = Sp, yp_off = Sp$y_off, yp_def = Sp$y_def, fix = fix, even = even)
  fit <- attr(m, "fit"); fit$lg <- attr(S, "lg"); fit$sc_per_poss <- sc_per_poss
  out <- centre(m, P)[, .(id, o_eff = o, d_eff = d, o_prior, d_prior, eff_o_raw = o_raw, eff_d_raw = d_raw,
                          eff_n = (n_off + n_def) / 2, prev_w_eff = prev_w, pair_o, pair_d)]
  attr(out, "fit") <- fit
  out
}

poss_model <- function(C, E, cr, box, P, prev = NULL, PREV = NULL, F = NULL, fix = NULL) {
  # the season's Poss rating is the sum of the turnover and rebound models; a window starts each at half
  half <- if (is.null(fix)) NULL else fix[, .(id, o = o / 2, d = d / 2)]
  if (is.null(F)) F <- player_features(box, P, cr, E, C)
  S <- poss_rows(C, cr)
  ch_per_poss <- nrow(S) / sum(S$start_type != "oreb")
  Sp <- if (!is.null(PREV)) PREV$poss else NULL
  {
    mt <- lineup_model(S, S$y_tov, S$y_tov, F, OFF_POSS, DEF_POSS, ch_per_poss, "tov", same_y = TRUE, prev = NULL,
                       Sp = Sp, yp_off = Sp$y_tov, yp_def = Sp$y_tov, fix = half)
    mr <- lineup_model(S, S$y_reb, S$y_reb, F, OFF_POSS, DEF_POSS, ch_per_poss, "reb", same_y = TRUE, prev = NULL,
                       Sp = Sp, yp_off = Sp$y_reb, yp_def = Sp$y_reb, fix = half)
    m <- copy(mt); k <- c("o", "d", "o_prior", "d_prior", "o_raw", "d_raw")
    for (j in k) set(m, j = j, value = mt[[j]] + mr[[j]][match(mt$id, mr$id)])
    attr(m, "fit") <- attr(mt, "fit"); attr(m, "fit")$fit_reb <- attr(mr, "fit")
  }
  fit <- attr(m, "fit"); start <- m[, .(id, o = o_prior, d = d_prior, n_off, n_def)]
  out <- centre(m, P)[, .(id, o_poss = o, d_poss = d, op_prior = o_prior, dp_prior = d_prior,
                          poss_o_raw = o_raw, poss_d_raw = d_raw, poss_n = (n_off + n_def) / 2)]
  attr(out, "fit") <- fit; attr(out, "start") <- start
  out
}
