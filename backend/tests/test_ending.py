"""A proper ending: beating the boss of level 25 wins the run. Go home, or dig on all the same."""

import pytest
from fastapi.testclient import TestClient

from app.engine import game_engine
from app.engine.boss_engine import boss_for_level
from app.engine.game_engine import GameRuleError
from app.main import app
from app.schemas.run import RunState
from app.services import game_service
from app.services.content import game_content

content = game_content()
LAST = content.levels.ending_after


def after_the_boss_of(level: int, beaten: bool = True, **state) -> RunState:
    run = game_engine.new_run("end", 3, content)
    run.level = level
    for key, value in state.items():
        setattr(run, key, value)
    game_engine._add_boss(run, content)
    run.target = content.levels.target(level)
    run.money = run.target + 4000
    run.start_money = run.money - 3000
    run.boss.defeated = beaten
    game_engine.finish_level(run, content)
    return run


def test_the_ending_comes_after_the_last_boss():
    assert boss_for_level(LAST, content) is not None
    assert max(level for boss in content.bosses for level in boss.levels) == LAST


def test_beating_the_last_boss_wins_the_run():
    run = after_the_boss_of(LAST)
    assert run.status == "won" and run.won
    assert run.level == LAST + 1 and run.items and run.market  # all set for digging on
    assert game_engine.can_continue(run, content)


def test_other_bosses_and_a_lost_fight_dont():
    assert after_the_boss_of(20).status == "choosing_upgrade"
    lost = after_the_boss_of(LAST, beaten=False)
    assert lost.status == "game_over" and not lost.won


def test_practice_never_ends_the_story():
    run = game_engine.new_practice_run("p", 3, content, LAST)
    run.boss.defeated = True
    game_engine.finish_level(run, content)
    assert run.status == "game_over" and not run.won


def test_going_home_ends_the_run_won():
    run = after_the_boss_of(LAST)
    money = run.money
    for _ in range(2):  # the second time changes nothing
        game_engine.go_home(run)
        assert run.status == "game_over" and run.won and run.money == money and run.items == []
    with pytest.raises(GameRuleError):
        game_engine.keep_digging(run, content)


def test_digging_on_leads_to_the_market_and_the_next_level():
    run = after_the_boss_of(LAST)
    for _ in range(2):
        game_engine.keep_digging(run, content)
        assert run.status == "choosing_upgrade" and run.market and run.won
    game_engine.leave_market(run, content)
    assert run.status == "playing" and run.level == LAST + 1
    game_engine.keep_digging(run, content)  # an answer that got lost, asked for again
    assert run.status == "playing"
    with pytest.raises(GameRuleError):
        game_engine.go_home(run)


def test_digging_on_without_anything_left_to_buy():
    run = after_the_boss_of(LAST)
    run.market, run.upgrade_choices = None, []
    game_engine.keep_digging(run, content)
    assert run.status == "playing"


def test_a_won_run_goes_on_like_any_other_and_stays_won():
    run = after_the_boss_of(LAST)
    game_engine.keep_digging(run, content)
    game_engine.leave_market(run, content)
    run.money = run.target + 10
    game_engine.finish_level(run, content)
    assert run.status == "choosing_upgrade" and run.level == LAST + 2
    game_engine.choose_upgrade(run, run.upgrade_choices[0].id, content)
    run.money = 0
    run.target = 99999
    game_engine.finish_level(run, content)
    assert run.status == "game_over" and run.won


@pytest.mark.parametrize("status", ["playing", "choosing_upgrade", "game_over"])
def test_neither_is_possible_before(status):
    run = game_engine.new_run("end", 3, content)
    run.status = status
    with pytest.raises(GameRuleError):
        game_engine.go_home(run)
    with pytest.raises(GameRuleError):
        game_engine.keep_digging(run, content)


def test_through_the_api():
    client = TestClient(app)
    run = game_service.store.get(client.post("/game/runs", json={"seed": 3}).json()["run_id"])
    url = f"/game/runs/{run.run_id}"
    assert client.post(f"{url}/go-home").status_code == 400
    run.status, run.won = "won", True
    game_service.store.save(run)
    assert client.get(url).json()["status"] == "won"
    assert client.post(f"{url}/resume").json()["status"] == "won"  # the page was closed during the ending
    assert client.post(f"{url}/keep-digging").json()["status"] in ("playing", "choosing_upgrade")
    run = game_service.store.get(run.run_id)
    run.status = "won"
    game_service.store.save(run)
    home = client.post(f"{url}/go-home").json()
    assert home["status"] == "game_over" and home["won"]
