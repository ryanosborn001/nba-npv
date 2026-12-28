# NPV: Net Possession Value (2026–27 NBA)

A player impact metric built from every play of the NBA season: **how many points a player adds per 100 possessions compared with a league-average player**, rebuilt every evening.

**Live dashboard: [ryanosborn001.github.io/nba-npv](https://ryanosborn001.github.io/nba-npv/)**

[![The NPV home page on Playoffs: 262 careers of 60+ playoff games, rating across and games played up, with LeBron James top right](docs/og.png)](https://ryanosborn001.github.io/nba-npv/)

- **Real ratings for 31 seasons** (1996–97 to today, plus the playoffs), built from the play-by-play of more than 35,000 games
- **Estimates back to 1973–74** from box scores, tested against seasons where the real rating is known and always marked as estimates
- **Backtested on 22 seasons:** predicts the rest of a season better than team averages do (correlation 0.46 against 0.39)

```
NPV = O-Eff + O-Poss + D-Eff + D-Poss
```

A team's points are **chances × points per chance**. NPV splits a player's impact the same way, at both ends of the floor, so the four factors add up without double counting:

| Factor | What it measures |
|---|---|
| **O-Eff** | How many more points his team scores per scoring opportunity with him on court |
| **O-Poss** | How many more scoring opportunities his team gets per possession: ball security, offensive rebounds |
| **D-Eff** | How many fewer points the opponent scores per scoring opportunity with him on court |
| **D-Poss** | How many fewer scoring opportunities the opponent gets: steals, forced turnovers, defensive rebounds |

All four are in points per 100 possessions, so they add up to NPV.

Every factor is judged **on/off and lineup-adjusted** (in the style of regularised adjusted plus-minus, RAPM), so a player is credited for what changes when he's on the floor, separated from his teammates and opponents. Individual stats only set a starting estimate: each factor's uses box-score rates chosen for that factor, plus his role (position, usage or playing time) (2P/3P shooting against shot-zone expectations and free-throw rate for O-Eff, rebound %, turnover types, block %, steals), and the lineup data decides how far to trust them.

The dashboard opens on a home page and has these sections, with light and dark modes and search (`/` or ⌘K):
- **Home:** every player as a mark on one line, which rearranges into a picture of each page: everyone this season, the best seasons since 1996–97, playoff careers, the teams, on/off differences, and any two stats against each other. Every mark opens a profile.
- **Players:** the four factors, offence and defence totals and NPV per 100 possessions for players with 250+ possessions (search finds the rest), switchable to per game, with position, team (pick from the logos), name and rookie/sophomore filters. Traded players move to their new team overnight and keep their season's numbers. Each player's page shows his NPV, offence and defence with league ranks (gold, silver and bronze for the top three), the four factors, his box score, shooting, shot selection and role stats (shot quality and shot making, rim and mid-range, usage, assist, rebound, steal and block rates and more) with percentiles by position, his playoff runs, and what his season is worth against his salary.
- **Peak:** every player's best finished season since 1996–97, or any one season back to 1973–74, with the same filters. It starts there because the league didn't record steals, blocks or offensive rebounds before then, and all four factors need them. Seasons before 1996–97 have no play-by-play, so theirs are estimates from box scores: they are marked as estimates and join the all-time list only with the "With estimates" button. The 3yr NPV tab rates three seasons in a row as one sample. Player pages also show each past season's NPV, league ranks, per-game numbers and season stats, with percentiles against players at the same position that season.
- **Playoffs:** NPV from playoff games alone, as best runs (conference finals or further), year by year, or whole careers (30+ games) with how far each player beat what his regular season says to expect. Real from 1997; 1974 to 1996 are estimates from playoff box scores, marked as such and off by default.
- **On/Off:** pick a team, then one player to see the team's results with him on and off the floor, or two teammates to see both on, only one, or neither, for any season or range of seasons since 1996–97: minutes, offence, defence, net and the four factors, with the difference underneath. Actual results, not adjusted, so a traded player stays with the team he played those minutes for.
- **Teams:** every team's record, projected record, playoff chances and offence and defence this season, from its results and from its players' NPV, with a page for each team.
- **Query:** find players by any mix of stats, this season or across every season, per game or per 100 possessions, with position and one-per-player filters. The search is written out as a headline and saved in the link.

A short About page is linked from the footer. Earlier pages (Home, Compare, Contracts, Standings and the old Teams pages) were taken off the site to keep it simple and are stored in [`archive/full-site`](archive/full-site); the pipeline still calculates everything behind them.

> Play-by-play, box scores, schedules and headshots: ESPN's public data. Play-by-play for 1996–97 to 2002–03 and older headshots: NBA. Salaries and positions: Basketball-Reference. A personal, non-commercial project; not affiliated with the NBA, ESPN or any team.

---

## How it works

**1. Rebuild every chance** (`R/02_parse.R`, `R/03_lineups_chances.R`). Each game's play-by-play is parsed, the ten players on court are rebuilt from substitutions, and the game is cut into chances. A chance starts on a change of possession or an offensive rebound and ends on a make, a defensive rebound, a turnover or the end of a period.
- A chance is valued by how it started. This season: after a steal 1.13 points, after an offensive rebound 1.02, after a defensive rebound 1.00, after a made basket 0.95.
- Garbage time (margin over 20 with 5 minutes or less left in the 4th or overtime) is removed. The On/Off page includes it unless switched off.

**2. Event credit** (`R/05_poss.R`). Turnovers cost the chance lost plus what the opponent gets from it, so live-ball turnovers cost more. Rebounds are worth a 1.05-point swing, counted only for the part that was unexpected for that type of miss. Steals, blocks the defence recovers and charges are credited the same way.

**3. Lineup regressions** (`R/06_eff.R`). Ridge regressions on who was on court for both teams, with every player's offence and defence estimated at once, plus home court: one per shot chance (the Eff parts), and for the Poss parts two separate ones, turnovers and rebounds, each with its own strength (like the factor splits public RAPM models use). Each is fitted on this season's chances plus last season's at 20% weight. Opponents' free-throw shooting is treated as luck and half of their three-point shooting too.

**4. Priors: where each player is pulled toward.** Each player is shrunk toward his own starting point, not toward zero:
- **Factor-specific profile (V2)**, learned from this season's on/off data. Each factor's prior uses box-score rates chosen for that factor (rates of the chances he had, not totals), plus his position, and usage (offence) or possessions per game (defence):
  - O-Eff: shot quality from his shot zones (restricted area, paint, short and long midrange, corner and above-the-break threes, from the play's distance and court position), 2P and 3P makes above those zones' expectation, free-throw % and trips drawn, points from assists.
  - O-Poss: offensive rebound %, ball security for his usage, live-ball turnovers, offensive fouls, assists.
  - D-Eff: block % (per opponent two-point try), shooting fouls committed.
  - D-Poss: defensive rebound %, steals, blocks his team recovers.
- **Replacement level** until the box score earns trust: about half box score at 1,000 possessions, 80% at 2,000. A hot month in 300 possessions can't put a bench player in the top ten.
- **The profile counts at 70%** of what a straight fit gives it (`PRIOR_MULT`), so lineup results have more say. Chosen by rating players on part of a season and checking against that season's other games, over eight seasons.
- **This season and last, with time decay.** Each of last season's chances (1,230 games of 2025–26 play-by-play) counts 20% of one this season. Last season's lineups had different teammates, which helps separate players who share the floor now. For a regular, this season is about 65% of the data in late December and over 80% by April.
- **Strength of the pull** is 70% of the cross-validated one, so this season's lineup results move a player further from his starting estimate.

**5. Players always on court together** (`pair_penalty()`). When a player shares most of his minutes with one stronger teammate, the data can't separate them. The weaker player of the pair is pulled harder toward his own prior (up to 3× when never apart), so the pair's together-effect goes to the stronger player and a role player isn't rated on his star's minutes.

**6. No team fitting.** NPV is not fitted to or checked against team net ratings: it rates individuals.

**7. What's behind each factor** (`R/14_oncourt.R`; shown on the stored full site). For the profiles, each team stat inside a factor (2P%, rim FG%, rim attempt rate, 3-point attempt rate, shot quality, free-throw trips, turnover and stolen-turnover rates, offensive rebound %) gets its own lineup regression, giving each player's adjusted effect on his team's and the opponents' numbers. These explain the factors and are not added into NPV. 3P% is left out: the lineup data can't yet separate anyone's effect on it from luck.

**8. Contract value** (`R/13_contract.R`). Value of his season = minimum salary + wins over replacement × dollars per win, with wins projected to 82 games (points over replacement a game × 82 ÷ points per win, fitted from this season's teams) and dollars per win = what the league pays above the minimum ÷ the wins it buys. Surplus = value − this season's salary, with no limits either way. Salaries come from Basketball-Reference's contracts table, downloaded by hand into `inputs/` (not committed; `scripts/contracts_from_bref.py` converts it), with ESPN's API for anyone missing. Experience (rookies, sophomores) comes from ESPN's API (`R/12_player_info.R`).

**9. Outputs** (`R/08_npv.R`). Rate (per 100 possessions) and per game (rate × possessions per game ÷ 100), against a league-average player. Replacement level (this season's sub-400-possession players, about −2.1 per 100) is used for contract value and wins added.

**Recent games** (`R/16_recent.R`; not shown on the site at the moment). The method can rate the last 10, 15 or 20 games: every game since the date by which the median team has played that many. The four models are refitted on those games only, with each player's season rating as his prior and a light penalty (a quarter of the cross-validated strength), so a regular's rating moves by up to about 2 points over 10 games. It shows who is running hot or cold against his season level, not a fresh rating from scratch.

**10. Win projections** (`R/15_wins.R`, `wins/`). Each remaining game gets an expected home margin: a × the two teams' players' NPV (offence O-Eff + O-Poss, defence D-Eff + D-Poss, weighted by each player's expected playing share that night, with ESPN's injury report and `wins/overrides.csv` applied) + b × their schedule-adjusted results so far + home court + rest. The rest of the season is simulated 10,000 times from today's records, with NBA tiebreakers and the play-in, giving projected records, 80% ranges, seed and playoff odds. Each player's wins added = (rating − replacement level) × possessions ÷ 100 ÷ points per win (the same figure as the contract values). The game-model weights in `wins/params.json` were fitted with a different player rating and were tested with NPV on past seasons (see "Where it's weak"). They're shown on the Teams tab (`R/23_teams.R`).

## How well does it hold up?

- **Data checks every run** (`R/09_checks.R`): points rebuilt from the play-by-play match the box score (small ESPN play-by-play gaps are logged; a game off by more than 6 points fails); each player's minutes from the rebuilt lineups match the box score; exactly five players per side on every play; both teams' possession counts agree.
- **Backtest on past seasons.** Rating players partway through a season and predicting the margins of the remaining games from the lineups that actually played, averaged over 2021–22 to 2025–26: correlation 0.47 (the first version's weightings 0.45, plain RAPM with last season 0.44, team average 0.37). It beat the team average in all 16 tests from 2018–19 on. Counting last season more would score slightly higher (0.48); it's kept at 20% so a rating reflects this season. The total holds up better than the split: D-Eff comes out somewhat too large and D-Poss too small.
- **Every season since 2003–04.** The same test over 2003–04 to 2024–25: correlation 0.46, against 0.39 for team averages.
- **Estimates for older seasons.** Trained on 2003–04 onwards and tested on 1996–97 to 2002–03, where real NPV is known: correlation 0.92 and a typical miss of 0.8 points for a regular season, 0.85 and 0.9 points for a playoff run, 0.83 and 0.9 points for a playoff career.
- **Against public RAPM, by rank (before the December 2026 weightings):** compared privately with this season's OpenRAPM for players with 600+ possessions (285 players): rank correlation 0.84 overall (0.80 offence, 0.77 defence), median rank gap 26 places, 0.79 rank agreement within teams. V1's priors (box-score stats in any factor) scored 0.85; the gap is within noise. The comparison is only used to find outliers and test changes; no OpenRAPM numbers are used in NPV or published.

### Where it's weak

- **It's early in the season.** Around 1,500–2,000 possessions per regular, on/off estimates still carry a lot of noise. The priors and last season's down-weighted chances keep it sensible, not certain.
- **Pairs that never separate** are resolved by assumption (the stronger player gets the credit), not by data.
- **ESPN doesn't name who drew non-shooting fouls or charges**, so those are spread across the players on court.
- **No deflection or tracking data**, so defenders who don't pile up steals, blocks or rebounds are judged mostly by their lineups.
- **The win projections gain only a little from NPV.** Tested on 2018–19 to 2025–26 without knowing later injuries or trades, the average miss was 4.6 wins per team with about 52 games left and 2.8 with about 30 left, against 4.7 and 2.9 from team results alone. Refitting the weights with NPV didn't clearly help.

## Running it

Requirements: R (4.5+) with data.table, glmnet, Matrix, httr2, jsonlite and yaml.

```bash
Rscript scripts/fetch_prev_season.R
```

One-off: downloads and parses last season (about 15 minutes), used in this season's priors.

```bash
Rscript run_pipeline.R
```

One command runs schedule → play-by-play (new games, plus the past week's for corrections) → parse → checks → event credit → lineup models → NPV → contract values → win projections → current rosters → dashboard → publish. Publishing (commit and push of `docs/`) is switched on with `publish: true` in `config.yml`.

### Daily schedule (8 pm Melbourne time)

It runs on a Windows PC. To install it:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install_schedule.ps1
```

This adds a Windows scheduled task, "NPV daily", that runs `scripts/run_daily.ps1` every evening at 8:00 pm (the PC's clock must be on Melbourne time). If the PC is off or asleep then, it runs as soon as it can afterwards. Add `-Remove` to take it off again.

## Project layout

```
run_pipeline.R             the one command
config.yml                 season, garbage-time rule, paths, publish switch
R/01_fetch_pbp.R           ESPN schedules and game summaries (cached; the past week's games are re-checked nightly for ESPN corrections)
R/02_parse.R               plays and box scores
R/03_lineups_chances.R     the ten players on court, chances
R/04_build_games.R         per-game cache, season tables
R/05_poss.R                chance values and event credit
R/06_eff.R                 features, priors, lineup ridge regressions (Eff, turnovers, rebounds), pair handling
R/07_team_totals.R         each team's players' NPV added up
R/08_npv.R                 the four factors together, last-season ratings, replacement level
R/09_checks.R              data checks
R/10_build_site.R          writes docs/data.js and the stored full site's data
R/11_publish.R             commit and push of docs/
R/12_player_info.R         ESPN experience and contract details (cached weekly)
R/13_contract.R            contract value and surplus
R/14_oncourt.R             on-court effects on each factor's team stats (stored full site)
R/15_wins.R                win projections (runs the model in wins/ with NPV ratings)
R/23_teams.R               numbers for the Teams tab and team pages
R/16_recent.R              last 10 / 15 / 20 games ratings (not on the site at the moment)
R/17_onoff.R               lineup results per team for the On/Off page
R/18_profile.R             season stats for the player pages, with percentiles by position
R/21_shots.R               shot charts for the player pages
R/19_positions.R           guard, forward or centre: this season's listed position (positions_now.csv), then positions.csv, then ESPN's label
R/20_rosters.R             each player's current team from ESPN's rosters, nightly (the site's team label only; ratings and On/Off are untouched)
wins/                      schedule, rosters, injuries, playing shares, team model, simulation, wins added
inputs/contracts.csv       salaries from Basketball-Reference (local only)
site/                      the dashboard source (index.html, app.js, styles)
archive/full-site/         the earlier, larger dashboard, stored
docs/                      the built site served by GitHub Pages
scripts/                   last-season download, past seasons (build_past_seasons.R from 2003-04, build_early_seasons.py before that), three-year ratings, playoffs, positions, photos, daily run and schedule
SPEC.md                    the full design spec
```

## Versions

- `npv-v1` (git tag): box-score priors, before the factor-specific rework.
- `npv-v2`: factor-specific rate priors, shot zones, on-court breakdowns, contracts, headshots, Offence/Defence columns, Rookies/Sophs filter.
- `full-site`: the last commit with the larger dashboard live (Home, Compare, Contracts, Standings, Teams).

## Credits

- NBA play-by-play, box scores, schedules, player experience and headshots: ESPN's public data.
- Play-by-play for 1996–97 to 2002–03: NBA.com, through [shufinskiy/nba_data](https://github.com/shufinskiy/nba_data).
- Older players' headshots and season photos: NBA.
- Salaries and each season's positions: Basketball-Reference (sports-reference.com).
- Team logos are trademarks of their NBA teams, loaded from ESPN and used only to identify each team. This project isn't affiliated with or endorsed by the NBA or its teams.

Code: MIT licence (see `LICENSE`). The NBA data remains subject to its owners' terms.
