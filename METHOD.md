# How NPV works

NPV (Net Possession Value) is how many points a player adds per 100 possessions compared with a league-average player. The site is at [ryanosborn001.github.io/nba-npv](https://ryanosborn001.github.io/nba-npv/).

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

Every factor is judged **on/off and lineup-adjusted** (in the style of regularised adjusted plus-minus, RAPM), so a player is credited for what changes when he's on the floor, separated from his teammates and opponents. Individual stats only set a starting estimate: each factor's uses box-score rates chosen for that factor, plus his position, usage or playing time (2P/3P shooting against shot-zone expectations and free-throw rate for O-Eff, rebound %, turnover types, block %, steals), and the lineup data decides how far to trust them.

## The site

One site with three sections, light and dark modes and search (`/` or ⌘K). On a player's page the section links open the same player in the other sections.

**[Season](https://ryanosborn001.github.io/nba-npv/season/)**, updated every night:
- **Players:** the four factors, offence, defence and NPV for players with 250+ possessions, per 100 possessions or per game. Player pages add league ranks, what is inside each factor, shot charts, season stats with percentiles by position, past seasons and contract value.
- **Peak:** every player's best season, or any one season back to 1973–74. 3yr NPV rates three seasons in a row as one sample.
- **Teams:** records, projected records, playoff chances, offence and defence.
- **On/Off:** a team's actual results with one player on and off the floor, or two together and apart, for any seasons since 1996–97. Not adjusted.
- **Query:** players by any mix of stats, this season or all seasons.

**[Playoffs](https://ryanosborn001.github.io/nba-npv/playoffs/)**: NPV from playoff games alone, by career, peak and year, with On/Off and skills. Real ratings from 1997, estimates for 1974 to 1996.

**[Rookies](https://ryanosborn001.github.io/nba-npv/rookies/)**: every rookie class since 1996–97, which rookie-season stats go with a high peak, predicted peaks for classes still playing (3-year NPV or 3-year RAPM, on a switch), and how careers moved after year one.

Earlier pages (Compare, Contracts, Standings) are stored in [`archive/full-site`](archive/full-site).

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
- **The same start for every position.** Guards, forwards and centres as groups all start from the same average. Without this, box scores started centres about half a point too high and the lineup data never fully took it back. The difference comes off the D-Eff start, because blocks and rebounds are where it came from. Players still differ within a position, and the lineup results can still move any player anywhere.
- **Replacement level** until the box score earns trust: about half box score at 1,000 possessions, 80% at 2,000. A hot month in 300 possessions can't put a bench player in the top ten.
- **The profile counts at 70%** of what a straight fit gives it (`PRIOR_MULT`), so lineup results have more say. Chosen by rating players on part of a season and checking against that season's other games, over eight seasons.
- **This season and last, with time decay.** Each of last season's chances (1,230 games of 2025–26 play-by-play) counts 20% of one this season. Last season's lineups had different teammates, which helps separate players who share the floor now. For a regular, this season is about 65% of the data in late December and over 80% by April.
- **Strength of the pull** is 70% of the cross-validated one, so this season's lineup results move a player further from his starting estimate.

**5. Players always on court together** (`pair_penalty()`). When a player shares most of his minutes with one stronger teammate, the data can't separate them. The weaker player of the pair is pulled harder toward his own prior (up to 3× when never apart), so the pair's together-effect goes to the stronger player and a role player isn't rated on his star's minutes.

**6. No team fitting.** NPV is not fitted to or checked against team net ratings: it rates individuals.

**7. What's behind each factor** (`R/14_oncourt.R`; shown on the stored full site). For the profiles, each team stat inside a factor (2P%, rim FG%, rim attempt rate, 3-point attempt rate, shot quality, free-throw trips, turnover and stolen-turnover rates, offensive rebound %) gets its own lineup regression, giving each player's adjusted effect on his team's and the opponents' numbers. These explain the factors and are not added into NPV. 3P% is left out: the lineup data can't yet separate anyone's effect on it from luck.

**8. Contract value** (`R/13_contract.R`). Value of his season = minimum salary + wins over replacement × dollars per win, with wins projected to 82 games (points over replacement a game × 82 ÷ points per win, fitted from this season's teams) and dollars per win = what the league pays above the minimum ÷ the wins it buys. Surplus = value − this season's salary, with no limits either way. Salaries come from Basketball-Reference's contracts table, downloaded by hand into `inputs/` (not committed; `scripts/contracts_from_bref.py` converts it), with ESPN's API for anyone missing. Experience (rookies, sophomores) comes from ESPN's API (`R/12_player_info.R`).

**9. Outputs** (`R/08_npv.R`). Rate (per 100 possessions) and per game (rate × possessions per game ÷ 100), against a league-average player. Replacement level (this season's sub-400-possession players, about −2 per 100) is used for contract value and wins added.

**Recent games** (`R/16_recent.R`; not shown on the site at the moment). The method can rate the last 10, 15 or 20 games: every game since the date by which the median team has played that many. The four models are refitted on those games only, with each player's season rating as his prior and a light penalty (a quarter of the cross-validated strength), so a regular's rating moves by up to about 2 points over 10 games. It shows who is running hot or cold against his season level, not a fresh rating from scratch.

**10. Win projections** (`R/15_wins.R`, `wins/`). Each remaining game gets an expected home margin: a × the two teams' players' NPV (offence O-Eff + O-Poss, defence D-Eff + D-Poss, weighted by each player's expected playing share that night, with ESPN's injury report and `wins/overrides.csv` applied) + b × their schedule-adjusted results so far + home court + rest. The rest of the season is simulated 10,000 times from today's records, with NBA tiebreakers and the play-in, giving projected records, 80% ranges, seed and playoff odds. Each player's wins added = (rating − replacement level) × possessions ÷ 100 ÷ points per win (the same figure as the contract values). The game-model weights in `wins/params.json` were fitted with a different player rating and were tested with NPV on past seasons (see "Where it's weak"). They're shown on the Teams tab (`R/23_teams.R`).

**11. Playoffs.** Each playoffs is rated on its own, from playoff games only. A player starts from his box score in those playoffs, with each position starting level, and his lineup results then move him. Short runs are pulled towards average. A career is the average of his playoffs, weighted by possessions. Playoffs before 1997 have no play-by-play, so they are estimates from box scores and are off by default.

**12. Rookies.** A linear regression on nine rookie-season skill stats (stocks per foul, points per 100 possessions, age, assist-to-usage ratio, shots per 100, total rebound %, free-throw %, fouls per 100 and corner three frequency) predicts a player's best 3-year NPV after his rookie year. A second one predicts his best 3-year RAPM, worked out here from the same lineups, from eleven (age, stocks per foul, true shooting, assists per 100, free throws per 100, steal-to-turnover ratio, free-throw %, total rebound %, corner 3P %, height and corner three frequency). The stats were added one at a time for as long as predictions of left-out classes improved. NPV, RAPM, Game Score, games, starts, minutes, team results and draft position are never inputs. Players who didn't last stay in, at fringe level (−2.08 NPV, −1.6 RAPM). Past rookies need 500 minutes, and this season's 150.

## How well does it hold up?

- **Data checks every run** (`R/09_checks.R`): points rebuilt from the play-by-play match the box score (small ESPN play-by-play gaps are logged; a game off by more than 6 points fails); each player's minutes from the rebuilt lineups match the box score; exactly five players per side on every play; both teams' possession counts agree.
- **Predicting the rest of a season.** Players were rated with about 52 games a team still to play, then used to predict the margins of those games from the lineups that actually played. Over the 22 seasons from 2004–05 to 2025–26 the correlation was 0.42, against 0.35 for team averages, and NPV was ahead in 21 of the 22. Starting every position level left this unchanged (0.420 with it, 0.421 without).
- **How the weightings were chosen.** On 2021–22 to 2025–26, averaged over two points in the season and before positions started level: 0.47 for these weightings, 0.45 for the first version, 0.44 for plain RAPM with last season and 0.37 for team averages. Counting last season more would score slightly higher (0.48). It's kept at 20% so a rating reflects this season. The total holds up better than the split between factors.
- **Estimates for older seasons.** Trained on 2003–04 onwards and tested on 1996–97 to 2002–03, where real NPV is known: correlation 0.92 and a typical miss of 0.8 points for a regular season, 0.85 and 0.9 points for a playoff run, 0.83 and 0.9 points for a playoff career.
- **Playoffs.** On playoff games left out of the ratings, starting positions level predicted about as well as not doing so (the difference was within noise).
- **Rookies.** On classes the model had not seen, predicted and actual peaks correlated 0.62 for NPV (typical miss 1.6 points) and 0.54 for RAPM (1.2 points). The top prediction in each of 24 classes was that class's best player 8 times for both, and one of its three best 16 times for NPV and 14 for RAPM. The number of stats was chosen on the same test, so these may be slightly flattering.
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

One command runs schedule → play-by-play (new games, plus the past week's for corrections) → parse → checks → event credit → lineup models → NPV → contract values → win projections → current rosters → dashboard → publish. The homepage is rebuilt with that night's ratings. Playoffs (when a playoffs is over) and Rookies are rebuilt by hand. Publishing (commit and push of `docs/`) is switched on with `publish: true` in `config.yml`.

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
R/10_build_site.R          writes the Season pages in docs/season/ and the stored full site's data
R/11_publish.R             commit and push of docs/
R/12_player_info.R         ESPN experience and contract details (cached weekly)
R/13_contract.R            contract value and surplus
R/14_oncourt.R             on-court effects on each factor's team stats (stored full site)
R/15_wins.R                win projections (runs the model in wins/ with NPV ratings)
R/24_sections.R            the homepage, Playoffs and Rookies around the Season pages
R/23_teams.R               numbers for the Teams tab and team pages
R/16_recent.R              last 10 / 15 / 20 games ratings (not on the site at the moment)
R/17_onoff.R               lineup results per team for the On/Off page
R/18_profile.R             season stats for the player pages, with percentiles by position
R/21_shots.R               shot charts for the player pages
R/22_elements.R            what is inside each factor
R/19_positions.R           guard, forward or centre: this season's listed position (positions_now.csv), then positions.csv, then ESPN's label
R/20_rosters.R             each player's current team from ESPN's rosters, nightly (the site's team label only; ratings and On/Off are untouched)
wins/                      schedule, rosters, injuries, playing shares, team model, simulation, wins added
inputs/contracts.csv       salaries from Basketball-Reference (local only)
site/                      source of the Season pages
sections/                  source of the homepage, Playoffs, Rookies and the switch between them
archive/full-site/         the earlier, larger dashboard, stored
docs/                      the built site served by GitHub Pages
scripts/                   last-season download, past seasons (build_past_seasons.R from 2003-04, build_early_seasons.py before that), three-year ratings, playoffs, positions, photos, homepage lists, daily run and schedule
METHOD.md                  this page
SPEC.md                    the design spec
```

## Versions

- `npv-v1` (git tag): box-score priors, before the factor-specific rework.
- `npv-v2`: factor-specific rate priors, shot zones, on-court breakdowns, contracts, headshots, Offence/Defence columns, Rookies/Sophs filter.
- `before-sections-2027-01-01`: the last commit before Season, Playoffs and Rookies became one site and every position started level.
- `full-site`: the last commit with the larger dashboard live (Home, Compare, Contracts, Standings, Teams).

## Credits

- NBA play-by-play, box scores, schedules, player experience and headshots: ESPN's public data.
- Play-by-play for 1996–97 to 2002–03: NBA.com, through [shufinskiy/nba_data](https://github.com/shufinskiy/nba_data).
- Older players' headshots and season photos: NBA.
- Salaries and each season's positions: Basketball-Reference (sports-reference.com).
- Team logos are trademarks of their NBA teams, loaded from ESPN and used only to identify each team. This project isn't affiliated with or endorsed by the NBA or its teams.

Code: MIT licence (see `LICENSE`). The NBA data remains subject to its owners' terms.
