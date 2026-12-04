from pipeline.verify import agreement, verdict, weighted_state_means


def test_weighted_state_means():
    rows = [
        {"stateabbr": "OH", "data_value": "10.0", "totalpop18plus": "100"},
        {"stateabbr": "OH", "data_value": "20.0", "totalpop18plus": "300"},
        {"stateabbr": "OH", "data_value": None, "totalpop18plus": "999"},
    ]
    assert weighted_state_means(rows) == {"OH": 17.5}


def test_weighted_state_means_skips_rows_without_a_weight():
    rows = [
        {"stateabbr": "TX", "data_value": "10.0", "totalpop18plus": "100"},
        {"stateabbr": "TX", "data_value": "90.0"},
    ]
    assert weighted_state_means(rows) == {"TX": 10.0}


def test_agreement_uses_common_states_and_median():
    result = agreement(
        {"OH": 12.0, "TX": 10.0, "CA": 9.0, "KY": 30.0},
        {"OH": 11.0, "TX": 13.0, "CA": 9.5},
    )
    assert result == {"n_states": 3, "median_abs_diff": 1.0, "median_state_value": 10.0, "relative_diff": 0.1}


def test_agreement_with_no_common_states():
    assert agreement({"OH": 12.0}, {"TX": 13.0}) == {
        "n_states": 0,
        "median_abs_diff": None,
        "median_state_value": None,
        "relative_diff": None,
    }


def test_agreement_reports_the_relative_difference():
    # the angina-only heart disease mapping: about 4% in the state tables against 6.3% in the counties
    a = agreement({"OH": 4.0, "TX": 4.0, "CA": 4.0}, {"OH": 6.3, "TX": 6.3, "CA": 6.4})
    assert a == {"n_states": 3, "median_abs_diff": 2.3, "median_state_value": 4.0, "relative_diff": 0.575}


def test_verdict_needs_coverage():
    assert verdict(49, 49, 1.0, 0.05) == "verified"
    assert verdict(48, 51, 0.1, 0.01) == "failed"
    assert verdict(0, 0, None, None) == "failed"


def test_verdict_needs_both_bars():
    assert verdict(49, 49, 1.9, 0.03) == "verified"  # a common measure: 1.9 points on about 60%
    assert verdict(49, 49, 1.9, 0.48) == "failed"  # the same gap on a 4% measure
    assert verdict(49, 49, 0.3, 0.15) == "verified" and verdict(49, 49, 0.3, 0.151) == "failed"
    assert verdict(49, 49, 2.0, 0.01) == "verified" and verdict(49, 49, 2.1, 0.01) == "failed"


def test_verdict_tolerates_a_few_suppressed_age_adjusted_states():
    # CDC withholds a state's age-adjusted figure when its sample is too thin
    # (Nevada, stroke, 2023). That is not a mapping problem.
    assert verdict(49, 48, 0.3, 0.09) == "verified"
    assert verdict(49, 45, 0.3, 0.09) == "verified"
    assert verdict(49, 44, 0.3, 0.09) == "failed"
