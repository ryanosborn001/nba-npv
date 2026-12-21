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
# Each model runs in three steps:
#   1. a light-shrinkage fit with no prior (estimates that aren't flattened toward 0)
#   2. a prior: those estimates regressed (weighted by chances) on box rates, usage and ESPN position
#      (guard / forward / centre), so each player is pulled toward what players of his role and
#      statistical profile are worth, not toward the league average
#   3. the final fit shrinking toward that prior, with strength chosen by cross-validation over whole games
#      The prior also blends in last season's lineup ratings, and the weaker player of a heavily
#      overlapping pair is pulled harder toward his prior (pair_penalty()).
#   4. calibration on held-out games, so the ratings are in true points per 100 (see calibrate()).

suppressPackageStartupMessages({ library(glmnet); library(Matrix) })

STAGE1_MULT <- 0.25          # step 1 uses a quarter of the cross-validated penalty
FINAL_MULT <- 0.6            # step 3 strength relative to cross-validated: below 1 leans on this season's lineup results
FINAL_MULT_DEF <- 0.5        # defence leans further on lineup results: box stats miss defenders who don't fill them
PREV_DISCOUNT <- 0.5         # a possession last season counts half as much as one this season
PREV_MAX <- 0.3              # most weight last season can have in a prior (player with no minutes yet)
PREV_OFF <- 600              # possessions this season at which last season drops out of the prior entirely
PAIR_FLOOR <- 0.3            # share of a player's possessions with one stronger teammate before extra pull starts
PAIR_MAX <- 3                # most extra pull (penalty multiple) for a player always on court with a stronger teammate
SHOT_K <- 800                # true-shot attempts before a player's shooting above expectation counts half
PRIOR_K <- 1000              # possessions before the box-score prior counts half; the rest is replacement level
REPL_PRIOR_POSS <- 400       # replacement level = what players under this many possessions are worth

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
  S[, y_def := y_off - (ftm - lg_ft * fta) - 0.5 * 3 * (fg3m - lg_3 * fg3a)]
  S[, home_off := as.numeric(off == home)]
  attr(S, "lg") <- c(ft = lg_ft, three = lg_3)
  S
}

# per-chance possession value for the offence, from the event credits (offence gains minus defence gains)
poss_rows <- function(C, cr) {
  S <- C[garbage == FALSE & end_type != "unrecorded"]
  y <- cr[!is.na(chance), .(y = sum(credit * fifelse(part == "O", 1, -1))), by = .(game_id, chance)]
  S <- merge(S, y, by = c("game_id", "chance"), all.x = TRUE)
  S[is.na(y), y := 0]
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
shot_features <- function(E, C) {
  CC <- C[garbage == FALSE, .(game_id, chance)]
  S <- merge(E[!is.na(chance) & (shot | ft) & !grepl("Technical", type)], CC,
             by = c("game_id", "chance"))
  S[, zone := miss_category(type, text, pts_att, ft)]
  S[, pts := fifelse(scoring, fifelse(ft, 1L, pts_att), 0L)]
  lg <- S[, .(xv = mean(pts)), by = zone]
  S[, xpts := lg$xv[match(zone, lg$zone)]]
  sh <- S[!is.na(p1), .(tsa = sum(!ft) + 0.44 * sum(ft), sh_pts = sum(pts), xpts = sum(xpts)), by = .(id = p1)]
  ast <- S[shot & scoring & !is.na(p2) & grepl("assists", text), .(ast_pts = sum(pts)), by = .(id = p2)]
  out <- merge(sh, ast, by = "id", all = TRUE)
  for (k in setdiff(names(out), "id")) set(out, which(is.na(out[[k]])), k, 0)
  attr(out, "lg") <- list(zone = setNames(lg$xv, lg$zone), ppt = sum(sh$sh_pts) / sum(sh$tsa))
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

cv_lambda <- function(X, y, prior, foldid, pf) {
  cv.glmnet(X, y, offset = as.vector(X %*% prior), alpha = 0, foldid = foldid, penalty.factor = pf,
            standardize = FALSE, intercept = TRUE, nlambda = 40)$lambda.min
}
ridge <- function(X, y, prior, pf, lambda) {
  f <- glmnet(X, y, offset = as.vector(X %*% prior), alpha = 0, lambda = lambda, penalty.factor = pf,
              standardize = FALSE, intercept = TRUE)
  prior + as.vector(coef(f))[-1]
}

# Calibration on games the fit has not seen. Shrinkage makes ridge estimates cautious, so their raw size
# understates real points. For each fold of whole games: fit on the other games, predict the held-out
# chances from the five players on each side, and regress what actually happened on the offence and
# defence predictions. A slope of 1.3 means real outcomes move 1.3 points for every predicted point, so
# multiplying by 1.3 puts the ratings in true points. Nothing is fitted to team net ratings.
calibrate <- function(X, y, prior, pf, lambda, foldid, np) {
  parts <- lapply(sort(unique(foldid)), function(k) {
    tr <- foldid != k; te <- !tr
    f <- glmnet(X[tr, ], y[tr], offset = as.vector(X[tr, ] %*% prior), alpha = 0, lambda = lambda,
                penalty.factor = pf, standardize = FALSE, intercept = TRUE)
    cf <- as.vector(coef(f)); b <- prior + cf[-1]
    Xt <- X[te, , drop = FALSE]
    data.table(po = as.vector(Xt[, 1:np] %*% b[1:np]), pd = as.vector(Xt[, np + 1:np] %*% b[np + 1:np]),
               r = y[te] - cf[1] - Xt[, 2 * np + 1] * b[2 * np + 1])
  })
  co <- coef(lm(r ~ 0 + po + pd, data = rbindlist(parts)))
  c(off = unname(co["po"]), def = unname(co["pd"]))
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
lineup_model <- function(S, y_off, y_def, F, f_off, f_def, scale, label, same_y = FALSE, prev = NULL) {
  players <- sort(unique(na.omit(c(as.vector(as.matrix(S[, paste0("o", 1:5), with = FALSE])),
                                   as.vector(as.matrix(S[, paste0("d", 1:5), with = FALSE]))))))
  np <- length(players); X <- design(S, players)
  games <- unique(S$game_id); set.seed(2027)
  foldid <- setNames(sample(rep(1:5, length.out = length(games))), games)[S$game_id]
  pf <- c(rep(1, 2 * np), 0); zero <- rep(0, 2 * np + 1)
  n_off <- tabulate(match(as.vector(as.matrix(S[, paste0("o", 1:5), with = FALSE])), players), np)
  n_def <- tabulate(match(as.vector(as.matrix(S[, paste0("d", 1:5), with = FALSE])), players), np)

  # 1. light-shrinkage fit, no prior
  lam0 <- cv_lambda(X, y_off, zero, foldid, pf)
  b_off <- ridge(X, y_off, zero, pf, lam0 * STAGE1_MULT)
  b_def <- if (same_y) b_off else ridge(X, y_def, zero, pf, lam0 * STAGE1_MULT)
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
  prior <- c(pr$po, -pr$pd, 0)
  # the weaker half of a heavily overlapping pair is pulled harder toward his prior
  pen_o <- pair_penalty(S, "o", players, pr$po); pen_d <- pair_penalty(S, "d", players, pr$pd)
  pf <- c(pen_o$pf, pen_d$pf, 0)

  # 3. final fit toward the prior, cross-validated strength
  lam <- cv_lambda(X, y_off, prior, foldid, pf) * FINAL_MULT
  lam_d <- if (same_y) lam else cv_lambda(X, y_def, prior, foldid, pf) * FINAL_MULT_DEF
  b_off <- ridge(X, y_off, prior, pf, lam)
  b_def <- if (same_y) b_off else ridge(X, y_def, prior, pf, lam_d)

  # 4. calibrate to true points on held-out games
  c_o <- calibrate(X, y_off, prior, pf, lam, foldid, np)
  c_d <- if (same_y) c_o else calibrate(X, y_def, prior, pf, lam_d, foldid, np)
  cal <- c(off = c_o[["off"]], def = c_d[["def"]])
  out <- data.table(id = players, o = 100 * scale * cal[["off"]] * b_off[1:np], d = -100 * scale * cal[["def"]] * b_def[np + 1:np],
                    o_prior = 100 * scale * cal[["off"]] * pr$po, d_prior = 100 * scale * cal[["def"]] * pr$pd,
                    o_raw = b_off[1:np], d_raw = -b_def[np + 1:np], n_off = n_off, n_def = n_def,
                    prev_w = v, pair_o = pen_o$share, pair_d = pen_d$share, pf_o = pen_o$pf, pf_d = pen_d$pf)
  attr(out, "fit") <- list(label = label, cal = cal, lambda = lam, lambda_def = lam_d, lambda0 = lam0,
                           home = 100 * scale * b_off[2 * np + 1],
                           repl_prior = 100 * scale * c(off = repl_o, def = repl_d), coef_off = coef(fo), coef_def = coef(fd),
                           r2_off = summary(fo)$r.squared, r2_def = summary(fd)$r.squared, n_rows = nrow(S))
  out
}

centre <- function(out, P) {
  out <- merge(out, P[, .(id, off_poss, def_poss)], by = "id", all.x = TRUE)
  wo <- fcoalesce(as.numeric(out$off_poss), 0); wd <- fcoalesce(as.numeric(out$def_poss), 0)
  out[, `:=`(o = o - weighted.mean(o, wo), d = d - weighted.mean(d, wd))]
  out[, c("off_poss", "def_poss") := NULL][]
}

# Offence: scoring efficiency (shot profile + believable shooting), points created by assists, usage,
# offensive rebounds. Raw points and attempts are left out: they let hot shooting straight in.
OFF_BOX  <- o0 ~ ts_value + ast_pts + usg + oreb + pos_g + pos_c
# Defence: box events, and how much his coach plays him (possessions per game).
DEF_BOX  <- d0 ~ dreb + stl + blk + pf + oreb + trust + pos_g + pos_c
# Poss priors use only events credited to the player himself: events shared evenly by all five on court
# (forced turnovers, charges, rebounds conceded) measure the lineup, and in a prior they would hand the
# team's results to every teammate. Turnovers enter as ball security for his usage, not as a raw count.
OFF_POSS <- o0 ~ ball_sec + usg + O_off_rebound + ast + pos_g + pos_c
DEF_POSS <- d0 ~ D_steal + D_def_rebound + D_block_recovered + dreb + stl + blk + pf + trust + pos_g + pos_c

eff_table <- function(C, E, box, P, Esc, cr, prev = NULL) {
  F <- player_features(box, P, cr, E, C)
  S <- eff_rows(C, E, Esc)
  sc_per_poss <- nrow(S) / sum(C$garbage == FALSE & C$start_type != "oreb")
  m <- lineup_model(S, S$y_off, S$y_def, F, OFF_BOX, DEF_BOX, sc_per_poss, "eff", prev = prev)
  fit <- attr(m, "fit"); fit$lg <- attr(S, "lg"); fit$sc_per_poss <- sc_per_poss
  out <- centre(m, P)[, .(id, o_eff = o, d_eff = d, o_prior, d_prior, eff_o_raw = o_raw, eff_d_raw = d_raw,
                          eff_n = (n_off + n_def) / 2, prev_w_eff = prev_w, pair_o, pair_d)]
  attr(out, "fit") <- fit
  out
}

poss_model <- function(C, E, cr, box, P, prev = NULL) {
  F <- player_features(box, P, cr, E, C)
  S <- poss_rows(C, cr)
  ch_per_poss <- nrow(S) / sum(S$start_type != "oreb")
  m <- lineup_model(S, S$y, S$y, F, OFF_POSS, DEF_POSS, ch_per_poss, "poss", same_y = TRUE, prev = prev)
  fit <- attr(m, "fit")
  out <- centre(m, P)[, .(id, o_poss = o, d_poss = d, op_prior = o_prior, dp_prior = d_prior,
                          poss_o_raw = o_raw, poss_d_raw = d_raw, poss_n = (n_off + n_def) / 2)]
  attr(out, "fit") <- fit
  out
}
