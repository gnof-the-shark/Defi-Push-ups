using Toybox.Application;
using Toybox.WatchUi;

class DefiPushUpsApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() {
        var view = new DefiPushUpsView();
        return [view, new DefiPushUpsInputDelegate(view)];
    }
}
