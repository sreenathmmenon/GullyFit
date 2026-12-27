"""Explicit live check for semantic drill search. Uses Sarvam credits."""

import json
from urllib.request import Request, urlopen
from urllib.error import URLError


def main():
    query = "catches above my head"
    request = Request(
        "http://127.0.0.1:8791/api/drills",
        data=json.dumps({"text": query}).encode(),
        headers={"Content-Type": "application/json", "X-GullyFit": "1"},
    )
    try:
        with urlopen(request, timeout=45) as response:
            matches = json.load(response)["matches"]
    except URLError:
        raise SystemExit("Check the local server and its Sarvam access.") from None
    if len(matches) != 3:
        raise SystemExit("Expected three ranked suggestions.")
    for position, drill in enumerate(matches, 1):
        print(position, drill["title"], "".join(drill["targets"]))
    if matches[0]["title"] != "High catches":
        raise SystemExit("The first suggestion differed from High catches.")


if __name__ == "__main__":
    main()
