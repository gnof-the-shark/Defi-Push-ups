using Toybox.Application;
using Toybox.Communications;
using Toybox.Graphics;
using Toybox.WatchUi;

class DefiPushUpsView extends WatchUi.View {
    var _serverUrl;
    var _name;
    var _challengeId;
    var _challengeName = "Défi Push-ups";
    var _challengeTotal = 0;
    var _personTotal = 0;
    var _count = 10;
    var _status = "Ouverture…";
    var _busy = false;

    function initialize() {
        View.initialize();
        var properties = Application.Properties;
        _serverUrl = properties.getValue("serverUrl");
        _name = properties.getValue("name");
        _challengeId = properties.getValue("challengeId");
        if (_serverUrl != null && _serverUrl.length() > 0 &&
            _serverUrl.substring(_serverUrl.length() - 1, _serverUrl.length()) == "/") {
            _serverUrl = _serverUrl.substring(0, _serverUrl.length() - 1);
        }
    }

    function onShow() {
        refresh();
    }

    function refresh() {
        if (_serverUrl == null || _serverUrl.length() == 0) {
            _status = "Configure l’URL dans Garmin Connect IQ.";
            WatchUi.requestUpdate();
            return;
        }
        if (_name == null || _name.length() == 0) {
            _status = "Configure ton nom dans Garmin Connect IQ.";
            WatchUi.requestUpdate();
            return;
        }
        if (_serverUrl.length() < 8 || _serverUrl.substring(0, 8) != "https://") {
            _status = "L’URL du site doit commencer par https://.";
            WatchUi.requestUpdate();
            return;
        }

        _busy = true;
        _status = "Chargement du défi…";
        WatchUi.requestUpdate();
        var options = {
            :method => Communications.HTTP_REQUEST_METHOD_GET,
            :headers => {"Accept" => "application/json"},
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        };
        Communications.makeWebRequest(
            _serverUrl + "/api/challenges",
            null,
            options,
            method(:onChallenges)
        );
    }

    function onChallenges(responseCode, data) {
        if (responseCode != 200 || data == null || data.size() == 0) {
            _busy = false;
            _status = "Défi introuvable. Vérifie la connexion.";
            WatchUi.requestUpdate();
            return;
        }

        var selected = null;
        for (var index = 0; index < data.size(); index += 1) {
            var challenge = data[index];
            if (_challengeId == null || _challengeId.length() == 0 ||
                challenge.get("id") == _challengeId) {
                selected = challenge;
                break;
            }
        }
        if (selected == null) {
            _busy = false;
            _status = "Défi non trouvé. Vérifie son identifiant.";
            WatchUi.requestUpdate();
            return;
        }

        _challengeId = selected.get("id");
        _challengeName = selected.get("name");
        _challengeTotal = selected.get("total");
        if (_challengeTotal == null) {
            _challengeTotal = 0;
        }
        var options = {
            :method => Communications.HTTP_REQUEST_METHOD_GET,
            :headers => {"Accept" => "application/json"},
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        };
        Communications.makeWebRequest(
            _serverUrl + "/api/pushups?challengeId=" + _challengeId,
            null,
            options,
            method(:onPeople)
        );
    }

    function onPeople(responseCode, data) {
        _busy = false;
        if (responseCode != 200 || data == null) {
            _status = "Défi chargé; classement indisponible.";
            WatchUi.requestUpdate();
            return;
        }

        _personTotal = 0;
        for (var index = 0; index < data.size(); index += 1) {
            var person = data[index];
            if (person.get("name") == _name) {
                _personTotal = person.get("count");
                break;
            }
        }
        if (_status != "Ajout enregistré !") {
            _status = "Prêt · ↑/↓ quantité · SELECT ajoute";
        }
        WatchUi.requestUpdate();
    }

    function changeCount(amount) {
        if (_busy) {
            return;
        }
        _count = _count + amount;
        if (_count < 1) {
            _count = 1;
        } else if (_count > 9999) {
            _count = 9999;
        }
        _status = "↑/↓ quantité · SELECT ajoute";
        WatchUi.requestUpdate();
    }

    function submitCount() {
        if (_busy || _challengeId == null || _challengeId.length() == 0) {
            return;
        }
        _busy = true;
        _status = "Enregistrement…";
        WatchUi.requestUpdate();
        var params = {
            "challengeId" => _challengeId,
            "name" => _name,
            "count" => _count
        };
        var options = {
            :method => Communications.HTTP_REQUEST_METHOD_POST,
            :headers => {
                "Content-Type" => "application/json",
                "Accept" => "application/json"
            },
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        };
        Communications.makeWebRequest(
            _serverUrl + "/api/pushups",
            params,
            options,
            method(:onSubmission)
        );
    }

    function onSubmission(responseCode, data) {
        _busy = false;
        if (responseCode != 201) {
            var error = data != null ? data.get("error") : null;
            _status = error != null ? error : "Échec. Vérifie le réseau et réessaie.";
            WatchUi.requestUpdate();
            return;
        }
        _status = "Ajout enregistré !";
        refreshTotals();
    }

    function refreshTotals() {
        var options = {
            :method => Communications.HTTP_REQUEST_METHOD_GET,
            :headers => {"Accept" => "application/json"},
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        };
        Communications.makeWebRequest(
            _serverUrl + "/api/challenges",
            null,
            options,
            method(:onRefreshedChallenges)
        );
    }

    function onRefreshedChallenges(responseCode, data) {
        if (responseCode == 200 && data != null) {
            for (var index = 0; index < data.size(); index += 1) {
                var challenge = data[index];
                if (challenge.get("id") == _challengeId) {
                    _challengeTotal = challenge.get("total");
                    break;
                }
            }
        }
        var options = {
            :method => Communications.HTTP_REQUEST_METHOD_GET,
            :headers => {"Accept" => "application/json"},
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        };
        Communications.makeWebRequest(
            _serverUrl + "/api/pushups?challengeId=" + _challengeId,
            null,
            options,
            method(:onRefreshedPeople)
        );
    }

    function onRefreshedPeople(responseCode, data) {
        if (responseCode == 200 && data != null) {
            for (var index = 0; index < data.size(); index += 1) {
                var person = data[index];
                if (person.get("name") == _name) {
                    _personTotal = person.get("count");
                    break;
                }
            }
        }
        WatchUi.requestUpdate();
    }

    function onUpdate(dc) {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var center = dc.getWidth() / 2;
        var line = dc.getHeight() / 5;
        dc.drawText(center, line / 2, Graphics.FONT_SMALL, _challengeName,
            Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(center, line + line / 2, Graphics.FONT_MEDIUM,
            "Total " + _challengeTotal, Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(center, line * 2 + line / 2, Graphics.FONT_SMALL,
            _name == null ? "" : _name + " : " + _personTotal,
            Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(center, line * 3 + line / 2, Graphics.FONT_MEDIUM,
            "+" + _count, Graphics.TEXT_JUSTIFY_CENTER);
        dc.drawText(center, line * 4 + line / 2, Graphics.FONT_XTINY,
            _status, Graphics.TEXT_JUSTIFY_CENTER);
    }
}

class DefiPushUpsInputDelegate extends WatchUi.InputDelegate {
    var _view;

    function initialize(view) {
        InputDelegate.initialize();
        _view = view;
    }

    function onKey(event) {
        var key = event.getKey();
        if (key == WatchUi.KEY_UP) {
            _view.changeCount(1);
            return true;
        }
        if (key == WatchUi.KEY_DOWN) {
            _view.changeCount(-1);
            return true;
        }
        if (key == WatchUi.KEY_ENTER) {
            _view.submitCount();
            return true;
        }
        return false;
    }
}
