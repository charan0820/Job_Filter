# Matcher update against the frozen benchmark

Run `node scripts/replay-benchmark.mjs` from the repository root to repeat the comparison. It reconstructs all 20 normalized listings and profiles and compares their current filter statuses and verdicts with the stored matcher observations from `06b64ea`.

Overall agreement improved from **15/20 to 17/20**. Mandatory status agreement improved from **55/68 to 58/68**. Hard false passes remained **0/23** reference failures or unknowns. Three cases still disagree with the reference verdict.

| Case | Filter changes | Verdict change |
| --- | --- | --- |
| 4 · Stackular | Mandatory compensation **Unknown → Pass**. The positive monthly stipend confirms pay. Its currency is still unspecified. | Remains **Needs verification** because location is unresolved. |
| 14 · FunnelStory | Mandatory experience **Unknown → Fail**. Five years falls short of the seven-year overall floor, independently of the Go requirement. | **Needs verification → Incompatible** |
| 15 · Dumbl | Mandatory experience **Unknown → Pass** for the stated three-year floor. Preferred employment **Fail → Unknown** because the listing combines a full-time header with a possible future transition from an initial contract. | **Needs verification → Meets requirements**. The unresolved employment preference does not veto the mandatory result. |

The other 17 cases retained their filter statuses and verdicts. Cases 11 and 12 already contained the corrected city in their normalized inputs. The country-only fix was therefore verified separately using the original failure fixture and the packaged Chrome worksheet. Live pages were not recaptured in this comparison. The original end-to-end score remains the previously measured 10/20.
