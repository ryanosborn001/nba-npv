# 22_elements.R: what each of the four factors is made of, for the profile pages.
#
# A factor is a lineup regression on one number per chance (06_eff.R). That number is a sum of pieces: where the shot
# came from, whether it went in at the rim, from mid-range or from three, free throws, turnovers, rebounds. Every step of the
# regression is linear once its strengths are set, so putting each piece through the same steps, at the same
# strengths, gives each player a value per piece, and his pieces add up to his factor exactly. Nothing is refitted and no rating changes.

ELEMENTS <- list(oe = c("play", "shots", "line", "rim", "mid", "three", "ft"), de = c("shots", "line", "rim", "mid", "three"),
                 op = c("stolen", "other", "reb"), dp = c("stolen", "other", "reb"))

# points per shot chance above expectation, piece by piece. Same rows, in the same order, as S (from eff_rows)
eff_pieces <- function(S, C, E) {
  X <- merge(E[!is.na(chance) & (shot | ft) & !grepl("Technical", type)], C[garbage == FALSE, .(game_id, chance)], by = c("game_id", "chance"))
  X[, zone := shot_zone(type, text, x, y, pts_att, ft)][, pts := fifelse(scoring, fifelse(ft, 1L, pts_att), 0L)]
  X[, xp := mean(pts), by = zone]                                                       # league points per attempt from that spot
  X[, g := fcase(ft, "ft", pts_att == 3, "three", zone == "rim", "rim", default = "mid")]
  K <- X[, .(xs = sum(xp * !ft), n_shot = sum(!ft), rim = sum((pts - xp) * (g == "rim")), mid = sum((pts - xp) * (g == "mid")), three = sum((pts - xp) * (g == "three"))), by = .(game_id, chance)]
  K <- K[S[, .(game_id, chance)], on = c("game_id", "chance")]; for (k in names(K)[-(1:2)]) set(K, which(is.na(K[[k]])), k, 0)
  lg <- attr(S, "lg"); e <- S$pts - S$y_off; has <- K$n_shot > 0
  O <- cbind(shots = fifelse(has, K$xs - e, 0), line = lg[["ft"]] * S$fta - fifelse(has, 0, e), rim = K$rim, mid = K$mid, three = K$three, ft = S$ftm - lg[["ft"]] * S$fta)
  gap <- S$y_off - rowSums(O); O[, "line"] <- O[, "line"] + gap                            # the odd point the play-by-play doesn't place
  D <- O; D[, "ft"] <- 0; D[, "three"] <- O[, "three"] - THREE_LUCK * 3 * (S$fg3m - lg[["three"]] * S$fg3a)      # opponents' luck, as in eff_rows
  stopifnot(max(abs(rowSums(D) - S$y_def)) < 1e-6)
  list(off = O, def = D, unplaced = mean(abs(gap) > 1e-6))
}
tov_pieces <- function(S, cr) {
  st <- unique(cr[kind == "steal" & !is.na(chance), .(game_id, chance)])[, s := 1]
  s <- st[S[, .(game_id, chance)], on = c("game_id", "chance")]$s; s[is.na(s)] <- 0
  cbind(stolen = S$y_tov * s, other = S$y_tov * (1 - s))
}

# the level start (R/06_eff.R, step 3b) comes out of these three D-Eff pieces: where positions differed, possessions of 1996-97 to 2025-26
DOWN <- c(shots = .27, line = .33, rim = .40)

# the model's own steps (stage 1, starting estimate, final fit, spread) on several pieces at once
split_model <- function(k, Yo, Yd) {
  X <- cbind(1, k$X); np <- k$np; p <- ncol(k$X); sw <- sum(k$wts); G <- as.matrix(crossprod(X, k$wts * X))
  solver <- function(pf, lam) { A <- G; diag(A) <- diag(A) + c(0, lam * sw * pf * p / sum(pf)) + 1e-9 * sw; R <- chol(A); function(b) backsolve(R, backsolve(R, b, transpose = TRUE)) }
  rhs <- function(Y) as.matrix(crossprod(X, k$wts * Y)); go <- rhs(Yo); gd <- rhs(Yd)
  # glmnet scales the target to spread 1 without rescaling a ridge penalty to match, so its working strength is lambda / spread of the whole target
  spread_of <- function(y) { m <- sum(k$wts * y) / sw; sqrt(sum(k$wts * (y - m)^2) / sw) }; yo <- rowSums(Yo); yd <- rowSums(Yd); pf0 <- c(rep(1, 2 * np), 0)
  o0 <- solver(pf0, k$lam0 * STAGE1_MULT / spread_of(yo))(go)[1 + 1:np, , drop = FALSE]; d0 <- -solver(pf0, k$lam0 * STAGE1_MULT / spread_of(yd))(gd)[1 + np + 1:np, , drop = FALSE]
  start <- function(B, f, n, mult) {      # starting estimate: regressed on the stats profile, pulled toward replacement level when he has played little
    m <- match(k$D$id, k$players); M <- model.matrix(delete.response(terms(f)), k$D); cf <- lm.wfit(M, B[m, , drop = FALSE], n[m])$coefficients; cf[is.na(cf)] <- 0
    P <- matrix(0, np, ncol(B)); P[m, ] <- M %*% cf; mu <- colSums(P * n) / sum(n)
    rp <- colSums(B[k$low, , drop = FALSE] * n[k$low]) / sum(n[k$low])
    k$w * sweep(PRIOR_MULT * sweep(P, 2, mu), 2, mu, "+") + (1 - k$w) * matrix(rp, np, ncol(B), byrow = TRUE) }
  pr <- rbind(start(o0, k$f_off, k$n_off), -start(d0, k$f_def, k$n_def), 0)
  prd <- pr; if (any(k$down != 0)) for (z in names(DOWN)) { j <- match(z, colnames(Yd)); prd[np + 1:np, j] <- prd[np + 1:np, j] + k$down * DOWN[[z]] }
  fin <- function(g, lam, y, pr) { base <- as.vector(k$X %*% rowSums(pr)); pr + solver(k$pf, lam / spread_of(y - base))(g - G[, -1] %*% pr)[-1, , drop = FALSE] }
  wide <- function(B, n, kk) { r <- n >= SPREAD_MIN_N; m <- colSums(B[r, , drop = FALSE] * n[r]) / sum(n[r]); sweep(kk * sweep(B, 2, m), 2, m, "+") }
  name <- function(M) { colnames(M) <- colnames(Yo); M }
  list(id = k$players, o = name(100 * k$scale * wide(fin(go, k$lam, yo, pr)[1:np, , drop = FALSE], k$n_off, k$ks[1])), d = name(-100 * k$scale * wide(fin(gd, k$lam_d, yd, prd)[np + 1:np, , drop = FALSE], k$n_def, k$ks[2])))
}

# last season's pieces, worked out once and kept
prev_pieces <- function() {
  f <- file.path(CFG$paths$cache_dir, "prev_pieces.rds"); if (file.exists(f)) return(readRDS(f))
  C <- load_rds("chances_prev"); E <- load_rds("events_prev"); cr <- poss_credits(E, C); S <- eff_rows(C, E, attr(cr, "values")$Esc); T <- poss_rows(C, cr)
  out <- list(eff = eff_pieces(S, C, E), tov = tov_pieces(T, cr), key_eff = S[, .(game_id, chance)], key_poss = T[, .(game_id, chance)]); saveRDS(out, f); out
}

# Playmaking as a piece of its own. The other offence pieces measure the whole team with him on court, so his passing is spread through them.
# For each piece: what it gives, on average, for the points a player's assists create, allowing for his shooting, usage and position.
# That part comes out of the piece and the parts add up to Playmaking, so the total is unchanged. P: players x pieces; F: their stats, same order
PLAY_STATS <- c("profile", "fg2_x", "fg3_x", "ft_x", "ftr", "ast_pts", "usg", "pos_g", "pos_c")
playmaking <- function(P, F, poss) {
  F <- as.data.frame(F)[, PLAY_STATS]; r <- which(poss >= 500 & complete.cases(F)); X <- cbind(1, as.matrix(F)); b <- lm.wfit(X[r, ], P[r, ], poss[r])$coefficients["ast_pts", ]
  a <- F$ast_pts - weighted.mean(F$ast_pts, poss, na.rm = TRUE); a[is.na(a)] <- 0; part <- outer(a, b); cbind(play = rowSums(part), P - part)
}

# R: tonight's ratings (build_npv), whose models were kept in KEEP. Returns id + one column per piece, e.g. oe_rim
factor_elements <- function(C, E, R, cr, PREV = prev_rows()) {
  S <- eff_rows(C, E, attr(cr, "values")$Esc); T <- poss_rows(C, cr); A <- eff_pieces(S, C, E); V <- tov_pieces(T, cr); B <- prev_pieces()
  same <- function(a, b) stopifnot(identical(a$game_id, b$game_id), identical(as.numeric(a$chance), as.numeric(b$chance)))
  same(B$key_eff, PREV$eff); same(B$key_poss, PREV$poss)
  e <- split_model(KEEP$eff, rbind(A$off, B$eff$off), rbind(A$def, B$eff$def))
  yt <- rbind(V, B$tov); t <- split_model(KEEP$tov, yt, yt); yr <- cbind(reb = c(T$y_reb, PREV$poss$y_reb)); r <- split_model(KEEP$reb, yr, yr)
  tab <- function(id, M, n, pre) { i <- match(id, R$id); w <- fcoalesce(as.numeric(R[[n]][i]), 0); M <- sweep(M, 2, colSums(M * w) / sum(w)); colnames(M) <- paste0(pre, "_", colnames(M)); data.table(id = id, M) }   # an average player is 0 on every piece
  O <- Reduce(function(a, b) merge(a, b, by = "id"), list(tab(e$id, e$o, "off_poss", "oe"), tab(e$id, e$d[, ELEMENTS$de], "def_poss", "de"), tab(t$id, t$o, "off_poss", "op"), tab(r$id, r$o, "off_poss", "op"), tab(t$id, t$d, "def_poss", "dp"), tab(r$id, r$d, "def_poss", "dp")))
  O <- O[id %in% R$id]      # not players who only played last season
  k <- paste0("oe_", setdiff(ELEMENTS$oe, "play")); D <- as.data.frame(KEEP$eff$D); Q <- playmaking(as.matrix(O[, ..k]), D[match(O$id, D$id), ], R$poss[match(O$id, R$id)])
  O[, oe_play := Q[, "play"]]; for (j in k) set(O, j = j, value = Q[, j])
  # they must add up to the factors, or none are shown. The two are solved in different ways, so a few hundredths apart is normal (the page shows one decimal and squares them up)
  full <- c(oe = "o_eff", de = "d_eff", op = "o_poss", dp = "d_poss"); i <- match(O$id, R$id)
  off <- sapply(names(full), function(k) max(abs(rowSums(O[, paste0(k, "_", ELEMENTS[[k]]), with = FALSE]) - R[[full[[k]]]][i])[R$poss[i] >= 250]))
  log_msg(sprintf("Factor pieces: add up to within %.3f (O-Eff), %.3f (D-Eff), %.3f (O-Poss), %.3f (D-Poss)", off["oe"], off["de"], off["op"], off["dp"]))
  if (max(off) > 0.1) stop("the pieces don't add up to the factors")
  O[]
}
