"""Log levels as a setting: the same five log calls, run with four different level settings.

Each setting means "write this level and everything more serious". The output shows which of
the five lines are written under each setting. It also shows Python's default: a program that
never sets a level writes only WARNING and above, so its INFO lines vanish.

Run: python3 levels_demo.py   (standard library only, Python 3.11+)
"""
import io
import logging

# The five calls one Checkout request makes, one at each level.
CALLS = [
    (logging.DEBUG, "cart contents: 3 items"),
    (logging.INFO, "order 1042 received"),
    (logging.WARNING, "payments slow, took 1,900 ms"),
    (logging.ERROR, "payments timed out after 2,000 ms"),
    (logging.CRITICAL, "cannot connect to database, exiting"),
]


def run_with(level: int) -> list[str]:
    """Runs the five calls through a logger set to `level` and returns the lines written."""
    out = io.StringIO()
    log = logging.getLogger(f"checkout-{level}")
    log.handlers.clear()
    log.propagate = False
    log.setLevel(level)
    handler = logging.StreamHandler(out)
    handler.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
    log.addHandler(handler)
    for call_level, msg in CALLS:
        log.log(call_level, msg)
    return out.getvalue().splitlines()


def no_setup_at_all() -> None:
    """A program that never configures logging: Python's default applies."""
    logging.getLogger("checkout").info("order 1042 received")      # not written
    logging.getLogger("checkout").warning("payments slow, took 1,900 ms")  # written


def configured_like_a_real_app() -> None:
    """The setup most small Python services use."""
    logging.basicConfig(
        level=logging.INFO,  # the setting: INFO and everything more serious
        format="%(asctime)s %(levelname)s %(name)s %(message)s",  # what each line looks like
        force=True,  # replace the default setup used above (only needed in this demo)
    )
    logging.getLogger("checkout").info("order 1042 received")


if __name__ == "__main__":
    print("Level numbers:", {logging.getLevelName(n): n for n, _ in CALLS})
    print("Root logger level before any setup:", logging.getLevelName(logging.getLogger().level))
    for setting in (logging.DEBUG, logging.INFO, logging.WARNING, logging.ERROR):
        lines = run_with(setting)
        print(f"\nsetting {logging.getLevelName(setting)}: {len(lines)} of 5 lines written")
        for line in lines:
            print("   ", line)
    print("\nNo setup at all (Python's default), one INFO and one WARNING call:")
    no_setup_at_all()
    print("\nbasicConfig(level=INFO), one INFO call:")
    configured_like_a_real_app()
