from main import app
def test_routes():
    paths={r.path for r in app.routes}
    assert '/analyze' in paths
    assert '/health' in paths
