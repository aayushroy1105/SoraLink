from soralink.catalog import load_intent_catalog
from soralink.auth.session import authenticated
from soralink.services import broadcast_service, requests_service
from .responses import success


def register(app):
    @app.get("/api/crew/pa/cards")
    @authenticated("crew")
    def pa_cards(session):
        cards = list(broadcast_service.load_pa_cards().values())
        return success({"cards": cards})

    @app.get("/api/content/pa_cards")
    def content_pa_cards():
        cards = list(broadcast_service.load_pa_cards().values())
        return success({"cards": cards})

    @app.get("/api/content/catalog")
    def content_catalog():
        intents = load_intent_catalog()
        crew_responses = requests_service.load_crew_responses()
        return success({
            "intents": intents,
            "crew_responses": crew_responses,
        })
