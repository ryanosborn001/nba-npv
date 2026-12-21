# 05_poss.R: O-Poss and D-Poss, the possession-volume parts of NPV.
#
# A team's points = shot chances x points per shot chance. The Eff parts (stage 3) measure
# points per shot chance; these two parts measure how many shot chances a player wins or
# takes away, valued at what the league gets from such a chance. Everything is measured
# from this season's play-by-play and is zero-sum: whatever one side gains, the other loses,
# so every team's players add up to its real margin from these events.
#
#   Turnover   value = expected points of the chance that was lost
#                      + the extra the opponent gets from the start it was handed (steals lead to fast breaks)
#                      steal: 50% to the player who lost it, 50% to the stealer
#                      offensive foul (charge), shot-clock / 8-second: 50% offence, 50% spread across the 5 defenders
#                      other dead-ball turnovers: 70% to the player, 30% spread across the 5 defenders
#   Rebound    value = rebound swing x how unexpected the rebound was (by miss type: free throw, three, at the rim, other)
#                      50% to the rebounder, 50% (as a cost) spread across the 5 players who lost it
#   Block      a block the defence recovers moves half of the rebounder's credit to the blocker
#   Team-only events (team rebounds, team turnovers): the player's share is spread across the five on court.

POSS_SHARES <- list(steal = 0.5, charge = 0.5, dead = 0.7, reb = 0.5, block = 0.5)

miss_category <- function(type, text, pts_att, ft) {
  feet <- suppressWarnings(as.numeric(sub(".*?([0-9]+)-foot.*", "\\1", ifelse(grepl("[0-9]+-foot", text), text, NA))))
  rim  <- grepl("Layup|Dunk|Tip|Putback|Alley Oop|Finger Roll", type) | (!is.na(feet) & feet <= 4)
  fifelse(ft, "free_throw", fifelse(pts_att == 3, "three", fifelse(rim, "rim", "two_other")))
}

chance_values <- function(C) {
  C <- C[garbage == FALSE]
  sc <- C[end_type %in% c("make", "miss_dreb", "miss_oreb")]
  V   <- C[, .(v = mean(pts), n = .N), by = start_type]
  Esc <- sc[, .(esc = mean(pts)), by = start_type]
  vv <- setNames(V$v, V$start_type)
  ends <- C[end_type %in% c("make", "miss_dreb"), .N, by = end_type]
  w_make <- ends[end_type == "make", N] / sum(ends$N)
  v_base <- w_make * vv[["after_make"]] + (1 - w_make) * vv[["dreb"]]
  list(V = vv, Esc = setNames(Esc$esc, Esc$start_type), esc_all = mean(sc$pts), v_base = v_base,
       swing = vv[["oreb"]] + vv[["dreb"]] - v_base)
}

poss_credits <- function(E, C) {
  CV <- chance_values(C)
  E <- copy(E)
  E <- merge(E, C[, .(game_id, chance, off, def, garbage, start_type)], by = c("game_id", "chance"), all.x = TRUE, sort = FALSE)
  setorder(E, game_id, ord)
  acols <- paste0("a", 1:5); bcols <- paste0("b", 1:5)
  A <- as.matrix(E[, ..acols]); B <- as.matrix(E[, ..bcols])
  off_is_a <- !is.na(E$off) & E$off == E$side_a
  OFF <- ifelse(matrix(off_is_a, nrow(E), 5), A, B)
  DEF <- ifelse(matrix(off_is_a, nrow(E), 5), B, A)
  out <- list()
  add <- function(ids, part, credit, kind, rows) {
    if (length(ids)) out[[length(out) + 1]] <<- data.table(id = ids, part = part, credit = credit, kind = kind,
                                                            game_id = E$game_id[rows], chance = E$chance[rows], tm = NA_character_)
  }
  spread <- function(M, rows, part, credit, kind) {      # credit split evenly across the 5 on court
    if (!length(rows)) return()
    add(as.vector(M[rows, , drop = FALSE]), part, rep(credit / 5, 5), kind, rep(rows, 5))
  }
  live <- !E$garbage %in% TRUE & !is.na(E$chance)

  # ---------------- turnovers
  is_tov <- (grepl("Turnover", E$type) | E$type == "Traveling") & live
  steal  <- is_tov & !is.na(E$p2) & grepl("steal", E$text, ignore.case = TRUE)
  charge <- is_tov & grepl("Offensive Foul", E$type)
  team_like <- is_tov & grepl("Shot Clock|8-Second|5-Second", E$type)
  esc <- CV$Esc[E$start_type]; esc[is.na(esc)] <- CV$esc_all
  tval <- esc + ifelse(steal, CV$V[["after_steal"]], CV$V[["after_tov"]]) - CV$v_base
  r <- which(steal);  s <- POSS_SHARES$steal
  add(E$p1[r], "O", -s * tval[r], "turnover", r); add(E$p2[r], "D", s * tval[r], "steal", r)
  r <- which(charge | team_like); s <- POSS_SHARES$charge
  rp <- r[!is.na(E$p1[r])]; rt <- r[is.na(E$p1[r])]
  add(E$p1[rp], "O", -s * tval[rp], "turnover", rp); spread(OFF, rt, "O", -s * tval[rt], "turnover")
  spread(DEF, r, "D", (1 - s) * tval[r], ifelse(charge[r], "charge_drawn", "forced_turnover"))
  r <- which(is_tov & !steal & !charge & !team_like); s <- POSS_SHARES$dead
  rp <- r[!is.na(E$p1[r])]; rt <- r[is.na(E$p1[r])]
  add(E$p1[rp], "O", -s * tval[rp], "turnover", rp); spread(OFF, rt, "O", -s * tval[rt], "turnover")
  spread(DEF, r, "D", (1 - s) * tval[r], "forced_turnover")

  # ---------------- rebounds (dead-ball team rebounds between free throws were dropped in stage 1: chance is NA there)
  E[, last_shot := nafill(fifelse(shot | (ft & !grepl("Technical", type)), ord, NA_integer_), "locf"), by = game_id]
  key <- E[, .(game_id, ord, m_type = type, m_text = text, m_pts = pts_att, m_ft = ft, m_tm = tm)]
  rb <- which(grepl("Rebound", E$type) & live & E$clock > 0 & !is.na(E$last_shot))
  mi <- key[E[rb, .(game_id, ord = last_shot)], on = c("game_id", "ord")]
  cat_ <- miss_category(mi$m_type, mi$m_text, mi$m_pts, mi$m_ft)
  blocked <- grepl(" blocks ", mi$m_text)
  is_o <- grepl("Offensive", E$type[rb])
  rates <- data.table(cat = cat_, o = is_o)[, .(p = mean(o)), by = cat]
  p <- rates$p[match(cat_, rates$cat)]
  sw <- CV$swing; s <- POSS_SHARES$reb
  # offensive rebound: offence wins (1 - p) x swing
  ro <- rb[is_o]; po <- p[is_o]; val_o <- (1 - po) * sw
  named <- !is.na(E$p1[ro])
  add(E$p1[ro][named], "O", s * val_o[named], "off_rebound", ro[named])
  spread(OFF, ro[!named], "O", s * val_o[!named], "off_rebound")
  spread(DEF, ro, "D", -(1 - s) * val_o, "rebound_lost")
  # defensive rebound: defence wins p x swing; a recovered block passes half the rebounder's share to the blocker
  rd <- rb[!is_o]; pd <- p[!is_o]; val_d <- pd * sw
  bl <- blocked[!is_o]
  shot_rows <- E[rd, .(game_id, ord = last_shot)]
  blk_id <- E[shot_rows, on = c("game_id", "ord"), p2]           # ESPN lists [shooter, blocker] on blocked shots
  blk_id[!bl] <- NA
  named <- !is.na(E$p1[rd])
  reb_share <- ifelse(!is.na(blk_id), s * (1 - POSS_SHARES$block), s)
  add(E$p1[rd][named], "D", reb_share[named] * val_d[named], "def_rebound", rd[named])
  spread(DEF, rd[!named], "D", reb_share[!named] * val_d[!named], "def_rebound")
  hb <- which(!is.na(blk_id))
  add(blk_id[hb], "D", s * POSS_SHARES$block * val_d[hb], "block_recovered", rd[hb])
  spread(OFF, rd, "O", -(1 - s) * val_d, "rebound_lost")

  cr <- rbindlist(out)[!is.na(id)]
  attr(cr, "values") <- list(V = CV$V, Esc = CV$Esc, v_base = CV$v_base, swing = CV$swing, oreb_rates = rates)
  cr
}

# on-court possessions (chances not started by an offensive rebound), non-garbage
oncourt_poss <- function(C) {
  C <- C[garbage == FALSE & start_type != "oreb"]
  o <- melt(C[, c("game_id", paste0("o", 1:5)), with = FALSE], id.vars = "game_id", value.name = "id")[, .(off_poss = .N), by = .(id)]
  d <- melt(C[, c("game_id", paste0("d", 1:5)), with = FALSE], id.vars = "game_id", value.name = "id")[, .(def_poss = .N), by = .(id)]
  g <- unique(rbind(melt(C[, c("game_id", paste0("o", 1:5)), with = FALSE], id.vars = "game_id", value.name = "id")[, .(game_id, id)],
                    melt(C[, c("game_id", paste0("d", 1:5)), with = FALSE], id.vars = "game_id", value.name = "id")[, .(game_id, id)]))[, .(games = .N), by = id]
  Reduce(function(a, b) merge(a, b, by = "id", all = TRUE), list(o, d, g))[!is.na(id)]
}

poss_table <- function(cr, P, box) {
  tot <- dcast(cr, id ~ part, value.var = "credit", fun.aggregate = sum, fill = 0)
  kinds <- dcast(cr, id ~ kind, value.var = "credit", fun.aggregate = sum, fill = 0)
  X <- merge(P, tot, by = "id", all.x = TRUE)
  for (k in c("O", "D")) set(X, which(is.na(X[[k]])), k, 0)
  # league average per possession, so the average player is 0
  lo <- sum(X$O) / sum(X$off_poss, na.rm = TRUE); ld <- sum(X$D) / sum(X$def_poss, na.rm = TRUE)
  X[, `:=`(o_poss = 100 * (O / off_poss - lo), d_poss = 100 * (D / def_poss - ld))]
  X[, `:=`(o_poss_pg = o_poss * off_poss / games / 100, d_poss_pg = d_poss * def_poss / games / 100)]
  last_tm <- box[order(game_id)][, .(name = last(name), tm = last(tm)), by = id]
  X <- merge(last_tm, X, by = "id")
  X <- merge(X, kinds, by = "id", all.x = TRUE)
  attr(X, "league") <- c(o = lo, d = ld)
  X[order(-(o_poss + d_poss))]
}
