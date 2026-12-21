# 13_contract.R: contract value. What a player's season is worth against what he is paid this season.
#
#   1. Projected wins over replacement (WAR):
#        points over replacement a game (NPV vs replacement, per game played) x 82 games / points per win
#   2. Points per win: fitted from this season's teams (win % on point differential a game).
#   3. Dollars per win: what the league pays above the minimum, spread over the wins it buys:
#        sum(salary - minimum salary) / sum(WAR, positive only)
#   4. Value = minimum salary + WAR x dollars per win, with no limits: a great season can be worth more
#      than any contract allowed, and a player who costs his team wins is worth less than nothing
#      Surplus = value - this season's salary  (positive: outperforming the contract)
#
# Salaries: ESPN's public core API (12_player_info.R). A local file inputs/contracts.csv, if present,
# overrides ESPN by player name. It is built from Basketball-Reference's contracts table, which the owner
# downloads by hand (columns: name, team, salary, years_left, guaranteed, future = "2027-28:amount[:P|T];...",
# P = player option, T = team option).

points_per_win <- function(events, games) {
  f <- events[, .(hs = max(home_score, na.rm = TRUE), as = max(away_score, na.rm = TRUE)), by = game_id]
  f <- merge(f, games[, .(game_id, home, away)], by = "game_id")
  t <- rbind(f[, .(tm = home, diff = hs - as)], f[, .(tm = away, diff = as - hs)])
  t <- t[, .(g = .N, wp = mean(diff > 0), d = mean(diff)), by = tm]
  b <- coef(lm(wp ~ d, data = t, weights = g))[["d"]]   # win % per point of differential a game
  # 1 / b points of season differential... per game: 82 games x b wins per point a game => points per win = 1 / b
  1 / b
}

norm_name <- function(x) {
  x <- stringi::stri_trans_general(x, "Latin-ASCII")
  x <- gsub("\\b(jr|sr|ii|iii|iv)\\b\\.?", "", tolower(x))
  gsub("[^a-z]", "", x)
}

contract_values <- function(R, info, events, games, season_games = 82) {
  X <- merge(R[, .(id, name, rep_g = npv_repl_pg)], info[, .(id, exp, salary, years_left)], by = "id", all.x = TRUE)
  X[, salary_src := fifelse(is.na(salary), NA_character_, "ESPN")]
  f <- "inputs/contracts.csv"
  if (file.exists(f)) {
    M <- fread(f, colClasses = list(character = c("name", "team", "future")))
    M[, key := norm_name(name)]
    M[, team := fcase(team == "PHO", "PHX", team == "CHO", "CHA", team == "BRK", "BKN", default = team)]
    X[, key := norm_name(name)]
    # a player paid by two teams (e.g. a waived deal) keeps the row of the team he plays for now, else his biggest
    M <- merge(M, R[, .(key = norm_name(name), cur = tm)], by = "key", all.x = TRUE, allow.cartesian = TRUE)
    M[, pick := order(-(team == cur & !is.na(cur)), -salary) == 1L, by = key]
    M <- unique(M[pick == TRUE], by = "key")
    hit <- X[M, on = "key", nomatch = 0L, which = TRUE]
    X[M, on = "key", `:=`(salary = as.numeric(i.salary), years_left = as.numeric(i.years_left),
                          future = i.future, guaranteed = as.numeric(i.guaranteed))]
    X[hit, salary_src := "file"]
    X[, key := NULL]
  }
  ppw <- points_per_win(events, games)
  X[, war := rep_g * season_games / ppw]
  paid <- X[!is.na(salary) & salary > 0]
  min_sal <- as.numeric(quantile(paid$salary, 0.05))   # the league minimum band (two-way deals sit below it)
  dpw <- sum(pmax(paid$salary - min_sal, 0)) / sum(pmax(paid$war, 0))
  X[, value := min_sal + war * dpw]
  X[, surplus := value - salary]
  attr(X, "meta") <- list(points_per_win = ppw, dollars_per_win = dpw, min_salary = min_sal,
                          coverage = nrow(paid) / nrow(X))
  X
}
