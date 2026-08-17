// -*- mode: js; js-indent-level: 4; indent-tabs-mode: nil -*-

const Main = imports.ui.main;
const Meta = imports.gi.Meta;
const St = imports.gi.St;
const Clutter = imports.gi.Clutter;
const GObject = imports.gi.GObject;

// Mouse-driven resize grab ops (as opposed to the single KEYBOARD_RESIZING_*
// family Cinnamon's own Alt+F8 popup already handles via 'show-resize-popup').
const MOUSE_RESIZE_OPS = [
    Meta.GrabOp.RESIZING_N,
    Meta.GrabOp.RESIZING_S,
    Meta.GrabOp.RESIZING_E,
    Meta.GrabOp.RESIZING_W,
    Meta.GrabOp.RESIZING_NE,
    Meta.GrabOp.RESIZING_NW,
    Meta.GrabOp.RESIZING_SE,
    Meta.GrabOp.RESIZING_SW,
];

// Same widget shape as Cinnamon's built-in ResizePopup (windowManager.js),
// reusing its 'resize-popup' CSS class so it looks identical.
const ResizeHudPopup = GObject.registerClass(
class ResizeHudPopup extends St.Widget {
    _init() {
        super._init({ layout_manager: new Clutter.BinLayout() });
        this._label = new St.Label({
            style_class: 'resize-popup',
            important: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: true,
            y_expand: true
        });
        this.add_child(this._label);
        Main.uiGroup.add_actor(this);
    }

    update(metaWindow) {
        let rect = metaWindow.get_frame_rect();
        this._label.set_text("%d × %d".format(rect.width, rect.height));
        this.set_position(rect.x, rect.y);
        this.set_size(rect.width, rect.height);
    }
});

let popup = null;
let grabbedWindow = null;
let sizeChangedId = 0;
let positionChangedId = 0;
let beginId = 0;
let endId = 0;

function _cleanup() {
    if (grabbedWindow) {
        if (sizeChangedId)
            grabbedWindow.disconnect(sizeChangedId);
        if (positionChangedId)
            grabbedWindow.disconnect(positionChangedId);
    }
    sizeChangedId = 0;
    positionChangedId = 0;
    grabbedWindow = null;

    if (popup) {
        popup.destroy();
        popup = null;
    }
}

function _onGrabBegin(display) {
    // The 'grab-op-begin' signal's extra positional args don't reliably carry
    // (window, op) in this Muffin build (confirmed empirically: they showed up
    // as unrelated/misordered types). Pull both off the display directly instead,
    // same pattern windowMenu.js uses (display.get_grab_op()) and closeDialog.js/
    // panel.js/layout.js use (display.focus_window) elsewhere in this codebase.
    let op = display.get_grab_op();
    let metaWindow = display.focus_window;

    if (!metaWindow || typeof metaWindow.get_frame_rect !== 'function' || MOUSE_RESIZE_OPS.indexOf(op) === -1)
        return;

    grabbedWindow = metaWindow;
    popup = new ResizeHudPopup();
    popup.update(metaWindow);

    let onChange = () => {
        if (popup)
            popup.update(metaWindow);
    };
    sizeChangedId = metaWindow.connect('size-changed', onChange);
    positionChangedId = metaWindow.connect('position-changed', onChange);
}

function _onGrabEnd(display) {
    _cleanup();
}

function init(metadata) {
}

function enable() {
    beginId = global.display.connect('grab-op-begin', _onGrabBegin);
    endId = global.display.connect('grab-op-end', _onGrabEnd);
}

function disable() {
    _cleanup();
    if (beginId) {
        global.display.disconnect(beginId);
        beginId = 0;
    }
    if (endId) {
        global.display.disconnect(endId);
        endId = 0;
    }
}
