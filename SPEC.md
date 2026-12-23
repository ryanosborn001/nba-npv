# NPV: Net Possession Value (2026–27 NBA)

A player impact metric built from this season's play-by-play. Every number is in **points per 100 possessions compared with a league-average player (0)**.

```
NPV = O-Eff + O-Poss + D-Eff + D-Poss
```

| Part | Meaning | How it's measured |
|---|---|---|
| **O-Eff** | Points his team scores per chance while he's on court, above average | Lineup regression (adjusted for teammates and opponents) |
| **O-Poss** | Extra scoring chances he wins or keeps for his team | Lineup regression on turnovers and rebounds; event credits set the values: offensive rebounds, avoiding turnovers, committing offensive fouls (−) |
| **D-Eff** | Points the opponent scores per chance while he's on court, below average | Lineup regression (adjusted for teammates and opponents) |
| **D-Poss** | Opponent chances he ends or takes away | Lineup regression on turnovers and rebounds; event credits set the values: defensive rebounds (above expected), steals, blocks, charges drawn |

**Why the parts add up cleanly:** a team's points = chances × points per chance. The Eff parts measure points per chance and the Poss parts measure the number of chances, so nothing is counted twice. NPV rates individuals and is not fitted to team net ratings.

**Two versions:**
- **Rate:** per 100 possessions, for comparing players fairly.
- **Per game:** rate × his possessions per game ÷ 100, showing his real impact in the minutes he plays (a switch on the Players table).

A **replacement level** (this season's sub-400-possession players) is used for contract value and wins added; it isn't shown on the site.

---

## Data

- **Source:** ESPN's public play-by-play (the `summary` endpoint the wins model already uses). Cached: new games are downloaded each day, and the past week's games are re-checked for ESPN corrections.
- **Checked on a real game (21 Dec 2026).** ESPN has:
  - every shot (with court coordinates), make or miss, and the assister;
  - offensive and defensive rebounds, including team rebounds;
  - turnovers by type, and who stole the ball;
  - blocks (blocker and shooter), fouls by type, and free throws;
  - substitutions and starters, so the five players on court can be rebuilt for every play.
- **Gaps:**
  - ESPN doesn't name who **drew** a foul. For shooting fouls it's the free-throw shooter, which can be inferred.
  - **Charges and non-shooting fouls drawn** have no named player. Following the rule for team-only events, they're spread across the players on court. The lineup regression still credits the right players over time.

## Definitions

- **Chance:** starts on any change of possession **or an offensive rebound**, which counts as a new chance. It ends on a made shot (or the last free throw), a defensive rebound, a turnover or the end of a period.
- **Value of a chance:** expected points depend on how it starts. After a steal is worth more than after a made basket, which is worth more than after a dead ball. These values are measured from this season's data.
- **Event credit (Poss parts):**

| Event | Credit |
|---|---|
| Offensive rebound | + the value of the new chance, split with the shooter's miss context |
| Turnover | − the value of the opponent's resulting chance; **live-ball turnovers cost more** (they lead to fast breaks) |
| Offensive foul committed | O-Poss − |
| Offensive foul drawn (charge) | D-Poss +, spread across the five defenders |
| Defensive rebound | + only the share **above the expected rate**; most rebounds would have been the team's anyway |
| Steal | D-Poss + |
| Block | Credit **counts more when the defence recovers the ball** |
| Team-only events (team rebounds, shot-clock violations) | Spread across the five players on court |

- **Assists:** the passer gets a share of the made basket's value (about a third, tuned from the data); the shooter gets the rest. This feeds the box prior for O-Eff.
- **Fouls drawn** count towards O-Eff, through the free throws they produce.

## Adjustments

- **Teammates and opponents:** the Eff parts come from a ridge regression on lineup stints (every player's offence and defence at once).
  - The Poss parts are two regressions, turnovers and rebounds, each with its own strength (six-factor style).
  - Strength is 70% of the cross-validated value and the box-score profile counts at 70% of its fitted size (chosen by same-season backtest, noted in `R/06_eff.R`).
  - Players on bad teams still have room to prove themselves.
- **Priors:** each player starts from a prior built from **this season's box score**, before the lineup data takes over.
  - The prior itself is blended with **replacement level** until it earns trust: about half box score by 1,000 possessions, 80% by 2,000.
  - Each factor's prior uses box-score rates chosen for that factor, plus position, usage or playing time. The full list is in the README, section 4.
- **This season and last, with time decay:** last season's chances are in the regressions at 20% weight each, to lean on this season (about 65% of a regular's data in late December, over 80% by April). They help separate current teammates because last season's lineups differed.
- **Overlapping pairs:** a player who shares most of his possessions with a stronger teammate (by prior) gets extra pull toward his own prior (1x at 30% shared, up to 3x at 100%), so a pair's together-effect goes to the stronger player.
- **Spread:** no widening step is applied at this strength. No calibration to team results.
- **Opponent strength:** built in, because the regression includes the opposing five.
- **Shooting luck:**
  - Opponents' free-throw % is treated as pure luck (no credit or blame to defenders).
  - Opponents' 3-point % is treated as about half luck.
  - A player's own shooting counts as it happened.
- **Garbage time removed:** a margin over 20 points with under 5 minutes left in the 4th quarter (or overtime equivalent).
- **Players:** everyone who has played.

## Output

- **Public dashboard on GitHub Pages** (`ryanosborn001/nba-npv`), cut down to two sections on 23 December 2026:
  - **Players** (landing page): sortable by NPV, offence, defence or any factor, per 100 possessions or per game; position, team and experience filters. A player's team comes from ESPN's current rosters, read nightly, so trades show the next day; his numbers stay the same. Each player has one page: NPV, offence and defence with ranks, the four factors, season stats (shooting, shot selection, playmaking and defence) with percentiles among guards, forwards or centres (ESPN's position, corrected in positions.csv), box score, and his season's value against his salary.
  - **On/Off:** a team's actual results with one player on and off the floor, or two players together and apart, with the difference underneath.
  - **About:** a short explanation, linked from the footer.
  - The earlier pages (Home, Compare, Contracts, Standings, Teams) are stored in `archive/full-site`.
- **Private check (not published):** comparison with OpenRAPM, used only to list outliers for review. OpenRAPM numbers never appear on the public site.
- **Daily update** at 6:10 pm Melbourne time.
- **Publishing:** on (`publish: true`). Each daily run commits and pushes `docs/` to GitHub Pages (approved 21 Dec 2026).

## Validation

1. **Data checks every run:**
   - points rebuilt from play-by-play match the box score in every game;
   - minutes from the rebuilt lineups match the box score;
   - exactly 5 players on court for each team at all times;
   - every chance ends once.
2. **OpenRAPM by rank:** rank correlation, rank gaps and within-team rank agreement (private), plus held-out game prediction, to test changes.

## Build stages

| Stage | What's built |
|---|---|
| **0** | Folder, spec, R project setup |
| **1** | Data: download and cache play-by-play, parse events, rebuild lineups and chances, data checks |
| **2** | Chance values and event credit: O-Poss and D-Poss |
| **3** | Box prior and lineup regression: O-Eff and D-Eff, with shooting-luck and garbage-time handling; replacement level; per-game version |
| **4** | Validation: OpenRAPM rank comparison and outlier list for review |
| **5** | Dashboard: Players, On/Off, About (first built with more pages, now in `archive/full-site`) |
| **6** | Daily automation and public publishing |

Language: R (data.table, glmnet). The win-projection model is in `wins/`.

Credits on the site: play-by-play from ESPN's public data.
