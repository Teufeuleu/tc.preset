/* SPDX-License-Identifier: GPL-3.0-or-later */
/*
This js file is meant to be used in Cycling'74 Max for the [jsui] object.
It is designed to mimic [preset], but better. 

Copyright (C) 2026 Théophile Clet <contact@tflcl.xyz> - https://tflcl.xyz.

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <https://www.gnu.org/licenses/gpl-3.0.txt>.
*/

autowatch = 0;
// When developping, autowatch = 1 isn't enough. You also need to manually call the loadbang function, and then re-binding the pattrstorage.
// A "loadbang, pattrstorage test" message does the trick.

inlets = 1
setinletassist(0, "Connect to pattrstorage");

outlets = 5;
setoutletassist(0, "Outputs last triggered action");
setoutletassist(1, "Connect to umenu to list stored presets");
setoutletassist(2, "Connect to textedit to edit preset name");
setoutletassist(3, "Connect to toggle to show active presets lock state");
setoutletassist(4, "Dictionary out");


mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;

// LOOK
var slot_size = 14;
var slot_round = 0;
var slot_round_ratio = 0;

var margin = 4;
var spacing = 4;

var font_size = 13;
var font_name = "Arial";

var background_color = max.getcolor("theme_bgcolor"); //[0.2, 0.2, 0.2, 1];
var empty_slot_color = max.getcolor("theme_elementcolor"); //[0.349, 0.349, 0.349, 1];
var active_slot_color = max.getcolor("theme_color"); //[0.808, 0.898, 0.910, 1];
var stored_slot_color = max.getcolor("theme_accentcolor"); //[0.502, 0.502, 0.502, 1];
var interp_slot_color = [1.0, 1.0, 1.0, 0.8];
var border_color = [1.0, 1.0, 1.0, 0.85];
var text_color = max.getcolor("theme_textcolor"); //[0.129, 0.129, 0.129, 1];
var text_bg_color; set_text_bg_color();
var edited_color = [1, 0.49, 0.263, 1];

var color_1 = [0.743, 0.41, 0.501, 1]; // Color set for the filled slots. I don't like how this is declared. More info in color_wheel() declaration
var color_2 = [0.679, 0.405, 0.669,1];
var color_3 = [0.527, 0.459, 0.756, 1];
var color_4 = [0.367, 0.542, 0.712, 1];
var color_5 = [0.283, 0.606, 0.559, 1];
var color_6 = [0.316, 0.616, 0.377, 1];
var color_wheel_default = [color_1, color_2, color_3, color_4, color_5, color_6];
var color_wheel_custom = color_wheel_default.slice();
var color_wheel_size = 6;

// FEEL
var layout = 0;             // 0: grid mode (same as [preset]). 1: list mode
var display_interp = 1;     // Enable/disable the UI feedback when interpolating between presets
var ignore_slot_zero = 1;   // Makes previous_active_slot and interpolation display to ignore slot 0. Can be usefull when using slot 0 as a temporary step for interpolation.
var auto_writeagain = 0;    // When enabled, will send a "writeagain" to pattrstorage any time a preset is stored/deleted/moved/renamed/(un)locked
var menu_mode = 0;          // Populates the umenu connected to 2nd outlet with preset number and name (0), preset number only (1), or name only (2)
var scrollable = 0;         // Defines weither the object can be scrolled or not
var min_rows = 10;          // Minimum number of rows to display if scrollable is enabled
var color_mode = 0;         // Change the way the filled slots (stored presets) color is handeld. 0: stored_slot_color. 1: looping through color_1 to color_6. 2: Freely assign colors 1 to 6. 3: Set any color to any preset
var select_mode = 0;        // 0: single click to select and recall the slot. 1: single click to select the slot, double click to recall it.
var click_mode = 0;         // Set the behavior of single clicks. 0: normal (recall), 1: select, 2: store, 3: delete
var drag_mode = 1;          // Set the behavior of drag operations. 0: disabled, 1: move preset (default), 2: Interp (see interp_mode)
var interp_mode = 1;        // Set interpolation behavior when dragging. 0: off, 1: in-line interpolation, 2: multi interpolation
var interp_multi_radius = 1.5; // In use with drag_mode 3
var send_name = "none";     // The global name to send presets dict name to (received by the [receive] object)
var unique_names = false;   // When enabled, force names to be unique when renaming slots by appending "bis" to them. Gets applied only to subsequently renamed presets.
var autoname = false;       // Automatically name new presets when created as "Preset" followed by the slot id
var use_uid = 0;            // Generating UID for each presets when enabled. Requires a [pattr preset_metadata]
var timestamp = false;      // Generates a `created` and `modified` timestamp for each preset. Requires use_uid enabled
var recall_passthrough = true;  // By default (true), clicking a slot sends a recall message directly to [pattrstorage], and the jsui left outlet outputs a recall message once the recall is done. When disabled, clicking a slot will send a recall message straight from the jsui left outlet, so it's up to the user to forward the message to pattrstorage. It can be usefull for triggering interpolations with custom logic.
var store_passthrough = true;   // Same as recall_passthrough but for store messages triggered with shift+click. The store message message has to be routed back into [tc.preset] to be effective.
var ui_rename = false;       // Use the attached textedit, if any, to edit slot names directly in the JSUI frame when clicking a slot while holding the control key. When disabled, the textedit remains untouched but gets focused when clicking a slot while holding the control key.
var poll_edited = 0;        // If >0, check if current preset is edited every X seconds defined by the variable value.
var nbslot_edit = true;     // If nbslot_edit and scrollable are enabled, the last two visible slots are replaced by buttons to add or remove lines of slot.

// (WORK)
var is_jsui = this.box.maxclass === "jsui";
var pattrstorage_name = null;
var pattrstorage_obj = null;

var columns, rows = 0;
var slots = [];                 // Stores on screen box, name, lock and interpolation state for all slots
var slots_highest = 0;          // Highest filled preset slot number
var slots_count_display = 0;    // Number of slots to be displayed
var true_slots_count_display = 0; // Number of slots to be displayed, including 2 extra slots for nbslot_edit buttons used as buttons instead of preset slots
var filled_slots = [];          // List of stored slots
var filled_slots_dict = new Dict();

var active_slot = 0;            //Last recalled slot
var active_slot_edited = false; //Active slot edited state flag. See run_edited_poll_task()
var previous_active_slot = 0;   //Previously recalled slot
var previous_target = 0;        //Here to deal with ongoing interpolations
var selected_slot = 0;          //Last selected slot. Relevant especially when select_mode = 1. Otherwise it is the same as active_slot

var mess_with_presets = ['copy', 'insert', 'lockall', 'read', 'readagain', 'remove', 'renumber', 'storenext']; // Received messages that can mess with presets and thus requiring a resync
var to_ignore = ['active', 'alias', 'current', 'dump', 'edited', 'interp', 'priority', 'subscription']; // Messages that can come from psto and should be ignored to avoid feedback loops
var to_passthrough = ['clear', 'client_close', 'client_window', 'fade', 'fillempty', 'getactive', 'getalias', 'getclientlist', 'getcurrent', 'getedited', 'getinterp', 'getlockedslots', 'getpriority', 'getslotlist', 'getslotnamelist', 'getstoredvalue', 'getsubscriptionlist', 'grab', 'locate', 'purge', 'readagain', 'setall', 'setstoredvalue', 'storage_close', 'storagewindow', 'storeagain', 'subscribe', 'unsubscribe', 'writeagain', 'writejson', 'writexml']; // Messages that can be passed to psto 

var ui_width = box.rect[2] - box.rect[0];
var ui_height = box.rect[3] - box.rect[1];
var bg_width, bg_height = 0;

var mg = new MGraphics(ui_width, ui_height);
var base_drawing;
var is_painting_base = 0;

var half_slot_size, half_margin, half_spacing;
var last_x, last_y, last_hovered = -1;
var last_hovered_is_preset_slot = false;
var y_offset = 0; // handle scrolling
var drag_scroll = 0; // handle scrolling when dragging outside of boundaries
var shift_hold = 0;
var option_hold = 0;
var control_hold = 0;
var cmd_hold = 0;
var modifier = null; // null lock rename delete store drag_swap
var is_interpolating = 0;
var is_moving = 0;
var is_dragging = 0;    // Drag flag
var drag_slot = -1;     // Stores the slot that's being dragged
var is_writing = 0;

// Keeping track of various variables for dealing with color modes
var requested_slot = -1; // Which slot we're waiting a value for (used in get_all_presets_metadata)
var color_mode_candidate = 0; // Requested color mode. For modes 2 and 3 it is applied to color_mode once [pattr preset_metadata] is reachable
var is_listening_to_subscriptionlist = 0; //Filters out received subscriptionlist messages when not updating slot color values
var is_listening_to_clientlist = 0; // Set while looking for the preset_metadata address in the pattrstorage clientlist
var waiting_for_alias = null; // Flag when waiting for a specific alias
var metadata_pattr = null;
var metadata_pattr_address;
var metadata_updated = false; // Flag to write presets file after filling possible empty preset_metadata

var textedit_obj = null;
var textedit_initstate = {};
var is_typing_name = false;

var init_tsk;
var psto_auto_link_task = new Task(psto_auto_link, this);
psto_auto_link_task.interval = 200;
var poll_edited_task = new Task(do_poll_edited, this);

var has_loaded = false;

if (jsarguments.length>1) { // Depreciated, use "pattrstorage" attribute instead of jsarguments, or directly connect tc.preset to pattrstorage after its creation.
    setpattrstorage(jsarguments[1]);
}

// FUNCTIONS
function slot(left, top, right, bottom) {
    this.left = left ? left : 0;
    this.top = top ? top : 0;
    this.right = right ? right : 0;
    this.bottom = bottom ? bottom : 0;
    this.name = null;
    this.lock = 0;
    this.interp = -1;
    this.color_index = 0;
    this.color_custom = stored_slot_color;
    this.uid = 0;
    this.filled = false;
    this.created = null;
    this.modified = null;
    this.meta_loaded = false; // True once the preset_metadata content of this slot has been read (or written by store())

    this.init_color = function() {
        this.color_index = 0;
        this.color_custom = stored_slot_color;
    }

    this.clear = function() {
        this.name = null;
        this.lock = 0;
        this.interp = -1;
        this.color_index = 0;
        this.color_custom = stored_slot_color;
        this.uid = 0;
        this.filled = false;
        this.created = null;
        this.modified = null;
        this.meta_loaded = false;
    }

    this.set_geom = function(left, top, right, bottom) {
        this.left = left;
        this.top = top;
        this.right = right;
        this.bottom = bottom;
        this.center = {
            x: (left + right) / 2,
            y: (top + bottom) / 2,
        }
    }

    this.export_metadata = function () {
        var meta_dict = {};
        if (color_mode > 1) {
            var cstm = this.color_custom;
            var color_val = [this.color_index, cstm[0], cstm[1], cstm[2], cstm[3]];
            meta_dict['color']= color_val;
        }
        if (use_uid) meta_dict['uid'] = this.uid;
        if (timestamp) {
            meta_dict['created'] = this.created;
            meta_dict['modified'] = this.modified;
        }
        return JSON.stringify(meta_dict);
    }
}
slot.local = 1;

function loadbang() {
    // If running in a M4L device, for some reason loadbang needs to be delayed in order to properly get presets stored in Live set
    // So we bypass the initial loadbang, and we rely on init_tsk instead
    if (max.isplugin) return;
    do_loadbang();
}

function do_loadbang() {
    // post("loadbang\n");
    has_loaded = true;
    this.box.setboxattr('border', 0);
    find_pattrstorage(pattrstorage_name);
    if (!pattrstorage_name) {
        psto_auto_link_task.repeat();
    }
	calc_rows_columns();
    find_textedit();
}

init_tsk = new Task(delayed_init);
init_tsk.schedule(200);

function delayed_init() {
    if (!has_loaded) {
        do_loadbang();
    }
    if (arguments.callee.task.valid) {
            arguments.callee.task.freepeer();
    }
}
delayed_init.local = 1;

function psto_auto_link() {
    if (!pattrstorage_name) {
        var cords = this.box.patchcords;
        for (var c = 0; c < cords.inputs.length; c++) {
            if (cords.inputs[c].dstinlet == 0 && cords.inputs[c].srcobject.maxclass == "pattrstorage") {
                find_pattrstorage(cords.inputs[c].srcobject.getboxattr('varname'));
                calc_rows_columns();
                arguments.callee.task.freepeer();
                break;
            }
        }
    } else {
        arguments.callee.task.cancel();
    }
}

function calc_rows_columns(src) {
    half_margin = margin / 2;
	half_spacing = spacing / 2;
    half_slot_size = slot_size / 2;

    var previous_rows = rows;
    var previous_columns = columns;

    slots[0] = new slot(0, 0, 0, 0, "(tmp)", 0, -1, 0, stored_slot_color); // Slot 0 is valid, but not represented in the GUI (and never saved by pattrstorage)
    
    var minus_slots_carry = 0;
    if (layout == 0) {
        columns = Math.floor((ui_width - margin + spacing) / (slot_size + spacing));
        rows = Math.floor((ui_height - margin + spacing) / (slot_size + spacing));
        if (scrollable) {
            rows = Math.max(rows, Math.max(min_rows, Math.ceil(slots_highest/columns)));
            min_rows = Math.max(rows, min_rows);
            if (nbslot_edit) {
                rows += columns >= 2 ? 1 : 2;
                if (columns > 2) {
                    minus_slots_carry = columns - 2;
                }
            }
        }
    } else {
        columns = 1;
        rows = Math.floor((ui_height - margin + spacing) / (slot_size + spacing));
        min_rows = Math.max(rows, min_rows);
        if (scrollable) {
            rows = Math.max(rows, Math.max(min_rows, slots_highest));
            if (nbslot_edit) {
                rows += 2;
            }
        }
    }
    
    // Preventing useless redraws when resizing
    if (src === "resize" && layout === 0 && previous_rows === rows && previous_columns === columns) return false;
    
    true_slots_count_display = columns * rows - minus_slots_carry;
    slots_count_display = scrollable && nbslot_edit ? true_slots_count_display - 2 : true_slots_count_display;
        
    for (var i = 0; i < rows; i++) {
        var top = margin + i * (spacing+slot_size);
        var bottom = top + slot_size;
        for (var j = 0; j < columns; j++) {
            var left = margin + j * (spacing+slot_size);
            var right = left + slot_size;
            var cur = 1 + i * columns + j;

            if (slots[cur]) {
                // Filled slot, we only update geometry
                slots[cur].set_geom(left, top, right, bottom);
            } else {
                // Empty slot, possibly not initialized (if above slots_highest)
                slots[cur] = new slot();
                slots[cur].set_geom(left, top, right, bottom);
            }
            
        }
    }
	
    // Make sure presets above the displayed area have a slot, without wiping existing ones
    get_slot(slots_highest);
    paint_base();
    return true
}
calc_rows_columns.local = 1;

function draw_slot(id, scale, cont) {
    scale = typeof cont !== 'undefined' ? scale : 1;        // Sets scale to 1 by default if not passed as argument
    cont = typeof cont !== 'undefined' ? cont : mgraphics;  // Sets drawing context to mgraphics by default if not passed as argument

    var offset = slot_size * (1 - scale);
    var slot = slots[id];

    if(is_painting_base) {
        draw_slot_bubble(slot.left * scale, slot.top *scale, slot_size * scale, slot_size * scale, cont);

    } else {
        draw_slot_bubble(slot.left + offset, slot.top + offset, slot_size * scale, slot_size * scale, cont);
    }
    cont.fill();

    if (layout == 1) {
        // slot text background
        var bg_txt_pos_x = margin + slot_size + spacing;
        var bg_txt_pos_y = slot.top;
        var bg_txt_dim_w = ui_width - (2*margin + slot_size + spacing);
        var bg_txt_dim_h = slot_size;

        if (slot.filled) {
            cont.set_source_rgba(stored_slot_color);
        } else {
            cont.set_source_rgba(empty_slot_color);
        }

          // slot name
        cont.set_font_size(font_size*scale);
        var text;
        if (scrollable && nbslot_edit && (id > (true_slots_count_display - 2))) {
            if (id == true_slots_count_display - 1) {
                text = "remove slot";
            } else {
                text = "add slot";
            }
        } else {
            text = format_slot_name(id);
        }

        if (is_painting_base) {
            draw_text_bubble(bg_txt_pos_x * scale, bg_txt_pos_y * scale, bg_txt_dim_w * scale, bg_txt_dim_h * scale, text, cont);

        } else {
            draw_text_bubble(bg_txt_pos_x + offset, bg_txt_pos_y + offset, bg_txt_dim_w * scale, bg_txt_dim_h * scale, text, cont);
        }
    }

    if (scrollable && nbslot_edit) {
        cont.set_line_width(Math.floor(slot_size * 0.3));
        if (id > true_slots_count_display - 2) {
            cont.set_source_rgba(stored_slot_color);
            cont.move_to((slot.left + slot_size * 0.1) * scale, (slot.top  + half_slot_size) * scale);
            cont.rel_line_to(slot_size * 0.8 * scale, 0);
            cont.stroke();
        }
        if (id > true_slots_count_display - 1) {
            cont.move_to((slot.left + half_slot_size) * scale, (slot.top + slot_size * 0.1) * scale);
            cont.rel_line_to(0, slot_size * 0.8 * scale);
            cont.stroke();
        }
    }
}
draw_slot.local = 1;

function draw_slot_bubble(x, y, w, h, cont) {
    cont = typeof cont !== 'undefined' ? cont : mgraphics;

    // I assume rectange is faster to draw than rectangle_rounded. Btw rectangle_rounded is wacky when showing interpolation. Maybe *interp on  the first slot_round could solve this?
    if (slot_round) {
        cont.rectangle_rounded(x, y, w, h, slot_round_ratio * w, slot_round_ratio * h);
    } else {
        cont.rectangle(x, y, w, h);
    }
}
draw_slot_bubble.local = 1;

function draw_text_bubble(x, y, w, h, text, cont) {
    cont = typeof cont !== 'undefined' ? cont : mgraphics;
    // slot text background
    cont.rectangle_rounded(x, y, w, h, 4, 4);
    cont.fill();

    var text_dim = cont.text_measure(text);

    var txt_pos_x = x + spacing;
    var txt_pos_y = y + (text_dim[1] + h)/2 - text_dim[1]*0.18;

    cont.set_source_rgba(text_color);
    cont.move_to(txt_pos_x, txt_pos_y);
    cont.show_text(text.toString());
}
draw_text_bubble.local = 1;

function format_slot_name(id) {
    var text = id;
    var slot = slots[id];
    // If slot is locked, add brackets around its number
    if (slot.lock == 1) {
        text = '[' + text + ']';
    }
    // If slot has a name, append it to the preset name
    if ([null, '<(unnamed)>'].indexOf(slot.name) < 0 ) {
        text += ': ' + slot.name;
    }
    text = text.toString();
    return text;
}
format_slot_name.local = 1;

function paint_base() {
    // We draw all slots (empty and stored ones) so we don't have to for every redraw
    is_painting_base = 1;

    // Background
    bg_width = layout == 0 ? columns * (slot_size + spacing) - spacing + 2 * margin : ui_width;
    bg_height = rows * (slot_size + spacing) - spacing + 2 * margin;
	mg = new MGraphics(bg_width*2, bg_height*2);
    mg.set_source_rgba(background_color);
    mg.rectangle(0, 0, bg_width*2, bg_height*2);
    mg.fill();

    mg.select_font_face(font_name);
    mg.set_font_size(font_size);

    // All slots
    for (var i = 1; i <= true_slots_count_display; i++) {
        if (i != drag_slot) { //We mask the slot that is currently dragged as it is drawn at the mouse position already
            var slot = slots[i];
            if (slot.filled === true) {
                if (color_mode == 1) {
                    mg.set_source_rgba(color_wheel_custom[i % color_wheel_size]);
                } else if (color_mode == 2) {
                    mg.set_source_rgba(color_wheel_custom[Math.abs(slot.color_index) % color_wheel_size]);
                } else if (color_mode == 3) {
                    mg.set_source_rgba(slot.color_custom);
                } else {
                    mg.set_source_rgba(stored_slot_color);
                }
            } else {
                mg.set_source_rgba(empty_slot_color);
            }
            draw_slot(i, 2, mg);
        }
	}
    is_painting_base = 0;
    update_umenu();
	base_drawing = new Image(mg);
	mgraphics.redraw();
}
paint_base.local = 1;

function paint()
{
    // Handling Presentation mode enable/disable in jsui
    var cur_size = mgraphics.size;
    if (cur_size[0] != ui_width || cur_size[1] != ui_height) {
        onresize(cur_size[0], cur_size[1]);
        return
    }
    // post("redraw\n");
    mgraphics.select_font_face(font_name);
    mgraphics.set_font_size(font_size);
    mgraphics.translate(0, y_offset);
    // Draw the base, which includes empty and filled slots
    // It is first rendered at twice the size in order to make texts look nice and cripsy on hidpi discplays
    // So we need to scale it down here
    mgraphics.scale(0.5, 0.5);
    mgraphics.image_surface_draw(base_drawing);
    mgraphics.scale(2, 2);
    
    mgraphics.set_line_width(1);
    
    // Active slot
    if (is_dragging !== 1 && active_slot > 0 && active_slot <= slots_count_display) {
        var opacity = control_hold && last_hovered == active_slot ? active_slot_color[3] * 0.7 : active_slot_color[3];
        mgraphics.set_source_rgba(active_slot_color[0], active_slot_color[1], active_slot_color[2], opacity);
        if (color_mode) {
            if (!control_hold) {
                // If color_mode enabled, draw a bold border around the active slot only if control isn't hold (for rename/lock actions)
                draw_slot_bubble(slots[active_slot].left+1, slots[active_slot].top+1, slot_size-2, slot_size-2);
                mgraphics.set_line_width(2);
                mgraphics.stroke();
            }
        } else {
            draw_slot_bubble(slots[active_slot].left, slots[active_slot].top, slot_size, slot_size);
            mgraphics.fill();
        }
    }

    // Previous active slot
    if (is_dragging === 0 && previous_active_slot > 0 && previous_active_slot <= slots_count_display) {
        mgraphics.set_source_rgba(active_slot_color[0], active_slot_color[1], active_slot_color[2], active_slot_color[3] * 0.5);
        if (color_mode) {
            if (modifier === null) {
                draw_slot_bubble(slots[previous_active_slot].left+1, slots[previous_active_slot].top+1, slot_size-2, slot_size-2);
                mgraphics.set_line_width(2);
                mgraphics.stroke();
            }
        } else {
            draw_slot_bubble(slots[previous_active_slot].left, slots[previous_active_slot].top, slot_size, slot_size);
            mgraphics.fill();
        }
    }


    // Selected slot
    if (selected_slot > 0 && selected_slot <= slots_count_display && !(modifier === "rename" && last_hovered == selected_slot) && selected_slot != drag_slot) {
        mgraphics.set_source_rgba(active_slot_color);
        mgraphics.set_line_width(1);
        draw_slot_bubble(slots[selected_slot].left - 0.5, slots[selected_slot].top - 0.5, slot_size + 1, slot_size + 1);
        mgraphics.stroke();
    }

    // Interpolated slots
    if (is_dragging !== 1 && display_interp && is_interpolating) {
        for (var i = 1; i <= slots_count_display; i++) {
            var slot = slots[i];
            var interp = slot.interp;
            if (interp >= 0) {
                mgraphics.set_source_rgba(interp_slot_color);
                draw_slot_bubble(slot.left, slot.top, slot_size, slot_size);
                mgraphics.stroke();
                draw_slot_bubble(slot.left, slot.top + slot_size * (1-interp), slot_size, slot_size * interp);
                mgraphics.fill();
            }
        }
    }

    //Edited dot
    if (active_slot_edited && active_slot > 0 && active_slot <= slots_count_display) {
        mgraphics.set_source_rgba(edited_color);
        mgraphics.ellipse(slots[active_slot].left + 1, slots[active_slot].top + 1, slot_size/3, slot_size/3);
        mgraphics.fill();
    }

    //Hide dragged slot
    // if (is_dragging) {
    //     mgraphics.set_source_rgba(background_color);
    //     draw_slot_bubble(slots[drag_slot].left, slots[drag_slot].top, slot_size, slot_size);
    //     mgraphics.fill();
    // }

    // Hovered slot
    if ((last_hovered > -1) && is_dragging < 2) {
        var last_hovered_slot = slots[last_hovered];

        // Slot border
        if (last_hovered_slot.filled === false || (last_hovered_slot.filled === true && modifier === null)) {
            mgraphics.set_source_rgba(text_color[0], text_color[1], text_color[2], 0.8 * text_color[3]);
            mgraphics.set_line_width(1);
            draw_slot_bubble(last_hovered_slot.left, last_hovered_slot.top, slot_size, slot_size);
            mgraphics.stroke();
        }

        if (last_hovered_is_preset_slot) {
            var stroke_width = Math.round(1 + slot_size / 10);
            stroke_width = Math.max(2, stroke_width);
            if (modifier === "lock") {
                // About to lock/unlock
                var bracket_size = slot_size * 0.2;
                mgraphics.set_source_rgba(text_color);
                mgraphics.set_line_width(stroke_width);
                mgraphics.move_to(last_hovered_slot.left + bracket_size, last_hovered_slot.top);
                mgraphics.rel_line_to(-bracket_size, 0);
                mgraphics.rel_line_to(0, slot_size);
                mgraphics.rel_line_to(bracket_size, 0);
                mgraphics.move_to(last_hovered_slot.right - bracket_size, last_hovered_slot.top);
                mgraphics.rel_line_to(bracket_size, 0);
                mgraphics.rel_line_to(0, slot_size);
                mgraphics.rel_line_to(-bracket_size, 0);
                mgraphics.stroke();
            } else if (modifier === "delete" && last_hovered_slot.filled) {
                // About to delete
                mgraphics.set_source_rgba(0, 0, 0, 0.5);
                draw_slot_bubble(last_hovered_slot.left + 1, last_hovered_slot.top + 1, slot_size-2, slot_size-2);
                mgraphics.fill();
                
                var cross_size = 0.6;
                var cross_offset = slot_size * (1 - cross_size) * 0.5;
                mgraphics.set_source_rgba(text_color);
                mgraphics.set_line_width(stroke_width);
                mgraphics.move_to(last_hovered_slot.left + cross_offset, last_hovered_slot.top + cross_offset);
                mgraphics.rel_line_to(slot_size * cross_size, slot_size * cross_size);
                mgraphics.move_to(last_hovered_slot.right - cross_offset, last_hovered_slot.top + cross_offset);
                mgraphics.rel_line_to(-slot_size * cross_size, slot_size * cross_size);
                mgraphics.stroke();
            } else if (modifier === "store"){
                // About to store
                mgraphics.set_source_rgba(active_slot_color[0], active_slot_color[1], active_slot_color[2], 0.7);
                draw_slot_bubble(last_hovered_slot.left + 1, last_hovered_slot.top + 1, slot_size-2, slot_size-2);
                mgraphics.fill();

            } else if (modifier === "rename") {
                // About to rename
                mgraphics.set_source_rgba(text_color);
                mgraphics.set_line_width(stroke_width);
                mgraphics.move_to(last_hovered_slot.left - 1, last_hovered_slot.top);
                mgraphics.rel_line_to(slot_size + 2, 0);
                mgraphics.move_to(last_hovered_slot.left - 1, last_hovered_slot.bottom);
                mgraphics.rel_line_to(slot_size + 2, 0);
                mgraphics.stroke();
            }
        }

        if (layout == 0) {
            //Text (slot number and name)
            var text = null;
            if (scrollable && nbslot_edit && (last_hovered > (true_slots_count_display - 2))) {
                if (last_hovered == true_slots_count_display - 1) {
                    text = "remove slot row";
                } else {
                    text = "add slot row";
                }
            } else {
                text = format_slot_name(last_hovered);
            }
            var text_dim = mgraphics.text_measure(text);

            // Display the text bubble on top of the next slot to avoid hiding slots borders (useful when attempting to lock/rename/delete)
            var bg_txt_dim_w = text_dim[0] > slot_size ? text_dim[0] + 4 : slot_size + 4;
            var bg_txt_dim_h = text_dim[1] > slot_size ? text_dim[1] + 4 : slot_size + 4;
            var bg_txt_pos_x = last_hovered_slot.right + 2;
            var bg_txt_pos_y =  last_hovered_slot.top - 2;
            
            // If there is not enough place on the right and if there is more available place on the left, text is displayed on the left
            var arrow_on_left = true;
            if (bg_txt_pos_x + bg_txt_dim_w > ui_width && last_hovered_slot.left - half_spacing > ui_width - last_hovered_slot.right) {
                bg_txt_pos_x = last_hovered_slot.left - half_spacing - bg_txt_dim_w;
                arrow_on_left = false;
            }

            var txt_pos_x = text_dim[0] > slot_size ? bg_txt_pos_x + half_spacing : bg_txt_pos_x + (bg_txt_dim_w / 2) - (text_dim[0]/2);
            var txt_pos_y = bg_txt_pos_y + (bg_txt_dim_h + text_dim[1]) / 2 - text_dim[1]*0.18;

            // Bubble background
            mgraphics.set_source_rgba(text_bg_color);
            mgraphics.rectangle_rounded(bg_txt_pos_x, bg_txt_pos_y, bg_txt_dim_w, bg_txt_dim_h, 4, 4);
            // Draw an arrow pointing toward the preset slot
            if (arrow_on_left) {
                mgraphics.move_to(last_hovered_slot.right, last_hovered_slot.top + slot_size / 2);
                mgraphics.rel_line_to(2, 3);
                mgraphics.rel_line_to(0, -6);
                mgraphics.close_path();
            } else {
                mgraphics.move_to(last_hovered_slot.left, last_hovered_slot.top + slot_size / 2);
                mgraphics.rel_line_to(-2, 3);
                mgraphics.rel_line_to(0, -6);
                mgraphics.close_path();
            }
            mgraphics.fill();

            // Bubble text
            mgraphics.set_source_rgba(text_color);
            mgraphics.move_to(txt_pos_x, txt_pos_y);
            mgraphics.show_text(text.toString());
        }
        
    }

    // Drag slot
    if (is_dragging === 1) {
        if (layout == 0) {
            mgraphics.translate(last_x, last_y );
            mgraphics.rotate(0.15);
            mgraphics.scale(1.1, 1.1);

            // Slot shadow
            mgraphics.set_source_rgba(0, 0, 0, 0.15);
            for (var i = 0; i<4; i++) {
                draw_slot_bubble( i*0.4 + 1-slot_size/2, i*0.4 + 1-slot_size/2, slot_size + i*0.8, slot_size+i*0.8);
                mgraphics.fill();
            }
            draw_slot_bubble( 2-slot_size/2, 2-slot_size/2, slot_size, slot_size);
            mgraphics.fill();

            //Flying slot
            mgraphics.set_source_rgba(active_slot_color);
            draw_slot_bubble( -slot_size/2, -slot_size/2, slot_size, slot_size);
            mgraphics.fill();
        } else {
            mgraphics.translate(last_x, last_y );
            // rotate(0.15);
            mgraphics.set_source_rgba(active_slot_color);
            
            draw_slot_bubble( -slot_size/2, -slot_size/2, slot_size, slot_size);
            mgraphics.fill();
            // slot name
            var text = format_slot_name(drag_slot);
            var bg_txt_pos_x = slot_size/2+ spacing;
            var bg_txt_pos_y = -slot_size/2;
            var bg_txt_dim_w = ui_width - (2*margin + slot_size + spacing);
            var bg_txt_dim_h = slot_size;
            mgraphics.set_source_rgba(stored_slot_color);
            draw_text_bubble(bg_txt_pos_x, bg_txt_pos_y, bg_txt_dim_w, bg_txt_dim_h, text);

        }
    }

}
paint.local = 0;

function color_wheel() {
    // Rather than using an array of colors, each color has its own variable, so they can be declared as attributes and saved with the patch
    // But that makes the code sooo ugly...
    var args = arrayfromargs(arguments);
    if (args.length == 0) {
        // Reset to default
        color_wheel_custom = [];
        color_wheel_custom = color_wheel_default.slice();
        color_1 = color_wheel_default[0];
        color_2 = color_wheel_default[1];
        color_3 = color_wheel_default[2];
        color_4 = color_wheel_default[3];
        color_5 = color_wheel_default[4];
        color_6 = color_wheel_default[5];
    } else if (args.length == 5) {
        // Set color
        var n = args[0];
        var col = [args[1], args[2], args[3], args[4]]
        if (n > 0 && n < 7) {
            switch (n) {
                case 1:
                    color_1 = col;
                    break;
                case 2:
                    color_2 = col;
                    break;
                case 3:
                    color_3 = col;
                    break;
                case 4:
                    color_4 = col;
                    break;
                case 5:
                    color_5 = col;
                    break;
                case 6:
                    color_6 = col;
                    break;
            }
            color_wheel_custom[n - 1] = col;
        } else {
            error('color_wheel: index out of range\n');
        }
    }
    paint_base();
}

function setcolor() {
    if (metadata_pattr != undefined) {
        var args = arrayfromargs(arguments);
        var nb_args = args.length;
        var slot_nb = selected_slot;
        if (nb_args === 2 || nb_args === 5) {
            // First argument is the target slot number
            slot_nb = Math.floor(args[0]);
        }
        if (nb_args === 3 || nb_args > 5) {
            error("color: wrong number of arguments.\n");
        } else if (!(slot_nb >= 1) || slot_nb > slots_highest || !get_slot(slot_nb).filled) {
            error("color: slot " + slot_nb + " is not a stored preset.\n");
        } else  {
            var s = get_slot(slot_nb);
            if (nb_args === 0) {
                // Reset colors of selected slot to default values
                s.init_color();
            } else if (nb_args === 1) {
                // Set the color index of the currently selected slot (for when color_mode is 2)
                s.color_index = Math.floor(args[0]);
            } else if (nb_args === 2) {
                // Set the color index to the 2nd argument for the slot number defined by the 1st argument
                s.color_index = Math.floor(args[1]);
            } else if (nb_args === 4) {
                // Set the custom color of the currently selected slot (for when color_mode is 3)
                s.color_custom = [args[0], args[1], args[2], args[3]];
            } else if (nb_args === 5) {
                // Set the custom color for the slot number defined by the 1st argument to the color defined by following arguments in rgba format.
                s.color_custom = [args[1], args[2], args[3], args[4]];
            }
            update_preset_metadata_pattr(slot_nb);
            update_filled_slots_dict();
            paint_base();
            trigger_writeagain();
        }
    }
}

function connect_to_metadata_pattr() {
    var obj = this.patcher.getnamed("preset_metadata");
    if (!obj) {
        error("preset_metadata pattr not found.\n");
        metadata_pattr = null;
        return false;
    } else if (obj.maxclass != "pattr"){
        error("preset_metadata named object is not a pattr object.\n");
        metadata_pattr = null;
        return false;
    } else if (obj.getattr('invisible') == 1) {
        error("preset_metadata has been found but has invisible attribute set to 1\n");
        metadata_pattr = null;
        return false;
    } else {
        metadata_pattr = obj;
        resolve_metadata_pattr_alias();
        return true;
    }
}
connect_to_metadata_pattr.local = 1;

function resolve_metadata_pattr_alias() {
    waiting_for_alias = 'preset_metadata';
    to_pattrstorage('resolvealias', 'preset_metadata');
    // See function resolvealias for next step
}
resolve_metadata_pattr_alias.local = 1;

function get_metadata_pattr_address() {
    is_listening_to_clientlist = 1;
    to_pattrstorage("getclientlist");
}
get_metadata_pattr_address.local = 1;

function needs_metadata_pattr() {
    // Whether any enabled feature requires the [pattr preset_metadata] object
    return use_uid || timestamp || color_mode_candidate > 1;
}
needs_metadata_pattr.local = 1;

function on_metadata_pattr_ready() {
    // Called once [pattr preset_metadata] is found and addressable by the pattrstorage (directly or through its alias),
    // whatever triggered the connection (use_uid, timestamp or color_mode).
    is_listening_to_clientlist = 0;
    waiting_for_alias = null;
    if (color_mode_candidate > 1) {
        color_mode = color_mode_candidate;
    }
    // Load metadata of presets that were listed before the connection was made (only slots not loaded yet are fetched)
    to_pattrstorage("getslotlist");
    paint_base();
}
on_metadata_pattr_ready.local = 1;

function update_preset_metadata_pattr(s) {
    to_pattrstorage("setstoredvalue", "preset_metadata", s, slots[s].export_metadata());
}
update_preset_metadata_pattr.local = 1;

function get_all_presets_metadata() {
    if (metadata_pattr) {
            metadata_updated = false;
        if (filled_slots.length) {
            for (var i = 0; i < filled_slots.length; i++) {
                // Only fetch metadata for slots we don't already know about.
                // meta_loaded is reset by slot.clear() (resync, read, move, pattrstorage change) and on delete.
                if (!slots[filled_slots[i]].meta_loaded) {
                    get_preset_metadata(filled_slots[i]);
                }
            }
            requested_slot = -1;
            if (use_uid) {
                dedupe_uids();
            }
        }
        if (metadata_updated) {
            trigger_writeagain();
        }
    }
}
get_all_presets_metadata.local = 1;

function dedupe_uids() {
    // Presets created outside of tc.preset (copy, fillempty, storenext, or a hand-edited file) can end up sharing a uid.
    // The lowest numbered preset keeps it, the others get a new one.
    var seen = {};
    for (var i = 0; i < filled_slots.length; i++) {
        var s = filled_slots[i];
        var uid = slots[s].uid;
        if (uid) {
            if (seen.hasOwnProperty(uid)) {
                slots[s].uid = generateUID();
                update_preset_metadata_pattr(s);
                metadata_updated = true;
            }
            seen[slots[s].uid] = s;
        }
    }
}
dedupe_uids.local = 1;

function prepare_new_preset_metadata() {
    // Before letting pattrstorage store a new preset by itself (storenext), fill [pattr preset_metadata] with fresh metadata
    // so that the new preset doesn't inherit the one of the last recalled preset (uid, timestamps, color)
    if (metadata_pattr) {
        var tmp = new slot();
        if (use_uid) tmp.uid = generateUID();
        if (timestamp) {
            var date = new Date().toISOString();
            tmp.created = date;
            tmp.modified = date;
        }
        metadata_pattr.message(tmp.export_metadata());
    }
}
prepare_new_preset_metadata.local = 1;

function get_preset_metadata(s) {
    requested_slot = s;
    // Using 'getstoredvalue' doesn't return anything if the storage for a given client in a given preset is empty.
    // Which is a problem when we want to know if the value is empty or not
    // So instead we set the client to a known value, we recall the value for a given preset, and check f the value has changed.
    metadata_pattr.message(0);
    to_pattrstorage('recall', 'preset_metadata', s);

    var metadata_val = metadata_pattr.getvalueof();
    if (metadata_val == 0) {
        if (use_uid) {
            var uid = generateUID();
            slots[s].uid = uid;
        }
        update_preset_metadata_pattr(s);
        metadata_updated = true;
    } else {
        preset_metadata(metadata_val);
    }
    slots[s].meta_loaded = true;
}
get_preset_metadata.local = 1;

function preset_metadata(v) {
    // Parsing received data from preset_metadata pattr
    var meta_dict = {};
    if (requested_slot > -1 && v) {
        meta_dict = JSON.parse(v);
        if (meta_dict.hasOwnProperty('color')) {
            var args = meta_dict.color;
            if (args.length == 5) {
                var col = Math.max(0, Math.floor(args[0])) % color_wheel_size;
                slots[requested_slot].color_index = col;
                slots[requested_slot].color_custom = [args[1], args[2], args[3], args[4]];
            } else if (args.length == 4) {
                slots[requested_slot].color_index = 0;
                slots[requested_slot].color_custom = args;
            } else if (args.length == 1) {
                var col = Math.max(0, Math.floor(args)) % color_wheel_size;
                slots[requested_slot].color_index = col;
                slots[requested_slot].color_custom = stored_slot_color;
            }
        }
        if (meta_dict.hasOwnProperty('uid') && meta_dict.uid) {
            slots[requested_slot].uid = meta_dict.uid;
        } 
        if (meta_dict.hasOwnProperty('created')) {
            slots[requested_slot].created = meta_dict.created;
            slots[requested_slot].modified = meta_dict.modified;
        }
    }
}

function anything() {
    // Here just to avoid error messages in case pattrstorage sends unhandled message, like when  using getstoredvalue, getsubscriptionlist, getalias, etc.

    // Handle the "delete" messages here because we can't declare a "function delete" (it is a reserved word in js and cannot be used as a function name.
    if (messagename == "delete" && !is_dragging && !is_moving) {
        var v = arrayfromargs(arguments)[0];
            v = Math.floor(v);
        if (v >= 0) {
            get_slot(v);
            if (slots[v].lock > 0) {
                error('cannot delete locked slot ' + v + '\n');
            } else {
                slots[v].name = null;
                slots[v].interp = -1;
                slots[v].filled = false;
                slots[v].meta_loaded = false;
                if (active_slot == v) {
                    active_slot = 0;
                    selected_slot = 0;
                }
                if (previous_active_slot == v) {
                    previous_active_slot = 0;
                }
                                
                if (is_dragging === 0 && is_moving === 0) {
                    to_pattrstorage("delete", v);
                    to_pattrstorage("getslotlist");
                    set_active_slot(active_slot);
                    paint_base();
                    if (!is_dragging) {
                        outlet(0, "delete", v);
                        if (selected_slot == v) {
                            selected_slot = 0;
                            outlet(2, 'set');
                            outlet(3, 'set', 0);
                        }
                    }
                    trigger_writeagain();
                }
                
            }
        }
    } else if (to_ignore.indexOf(messagename) > -1) {
        // should be ignored by tc.preset (and sent to psto when applicable)
        // active, alias, clientlist, current, edited, interp, priority, slotname, subscription, read, resolvealias, write
        return
    } else if (messagename == "storeagain" && active_slot > 0) {
        // Go through store() so the preset keeps its own metadata (uid, color, created) and gets its modified timestamp updated,
        // instead of storing whatever [pattr preset_metadata] currently holds
        store(active_slot);
    } else if (mess_with_presets.indexOf(messagename) > -1 ) {
        // If the called function messes with presets, we resync the jsui
        if (messagename == "storenext") {
            prepare_new_preset_metadata();
        }
        var args = arrayfromargs(arguments);
        args.unshift(messagename);
        to_pattrstorage.apply(null, args);
        resync();
    } else if (to_passthrough.indexOf(messagename) > -1) {
        //Can be passed through without resync:
        // clear, client_close, client_window, dump (require to ignore client value messages), fade, fillempty, getactive, getalias, getclientlist, getcurrent, getedited, getinterp, getlockedslots, getpriority, getslotlist, getslotnamelist, getstoredvalue, getsubscriptionlist, grab, locate, purge, readagain (will trigger resync by sending the read notif), setall, setstoredvalue, storage_close, storagewindow, storeagain, subscribe, unsubscribe, writeagain, writejson, writexml
        var args = arrayfromargs(arguments);
        args.unshift(messagename);
        to_pattrstorage.apply(null, args);
    }
}

function bang() {
    to_pattrstorage("recall", active_slot);
}

function msg_int(v) {
    to_pattrstorage("recall", v);
}

function msg_float(v) {
    to_pattrstorage(v);
}

function pattrstorage(v) {
    find_pattrstorage(v);
    paint_base();
}

function slotlist() {
    filled_slots = arrayfromargs(arguments);
    // post('get filled slots list for', pattrstorage_name, ' : ', filled_slots, '\n');
    slots_highest = filled_slots.length ? filled_slots[filled_slots.length - 1] : 0;
    if (filled_slots.length) {
        // If the highest numbered preset is above the maximum number of displayed presets, we need to extend slots[] (existing slots are kept)
        get_slot(slots_highest);
        for (var i = 0; i < filled_slots.length; i++) {
            slots[filled_slots[i]].filled = true;
        }
        to_pattrstorage("getslotnamelist");
        get_all_presets_metadata();
    }
    // Always refresh the dict, so that it gets emptied when no preset is left
    update_filled_slots_dict();
}

function slotname() {
	var args = arrayfromargs(arguments);
    var slot = args[0];
    var name = args[1];
    if (slot === 'done') return;
    if (slot > 0 && name !== "(undefined)") {
        get_slot(slot);
        if (slots[slot].filled === false && name !== "<(unnamed)>") {
            // Removing parenthesis automatically added by pattrstorage if the preset has a name but isn't filled
            name = name.slice(1, -1);
        }
		slots[slot].name = name;
	}
}

function setslotname() {
    // Because [pattrstorage] doesn't output anything when renaming presets with "slotname", we use a custom "setslotname" instead, that will rename the active preset
    if (selected_slot > 0) {
        if (slots[selected_slot].lock == 0) {
            var sname = format_slotname(arrayfromargs(arguments).join(' '));
            if (sname != slots[selected_slot].name) {
                slotname(selected_slot, sname);
                to_pattrstorage("slotname", selected_slot, sname);
                update_umenu();
                update_filled_slots_dict();
                select(selected_slot);
                trigger_writeagain();
                if (layout == 1) {
                    paint_base();
                }
            }
        } else {
            error('Cannot set name of locked slot\n');
        }
    }
}

function format_slotname(name) {
    if (name === "<(unnamed)>") return name;
    return unique_names ? make_slotname_unique(name) : name;
}
format_slotname.local = 1;

function make_slotname_unique(name) {
    // Leftover from before using an uid. Found the bis bis bis presets funny (rather than bunch of (undefined) so I left this here
    var current_name = name;
    for (var i = 0; i < filled_slots.length; i++) {
        if (slots[filled_slots[i]].name === current_name && filled_slots[i] !== selected_slot) {
            return make_slotname_unique(name + ' bis');
        }
    }
    return current_name
}
make_slotname_unique.local = 1;

function text() {
    var input = arrayfromargs(arguments).join(' ');
    if (is_typing_name) {
        // Note: This will work only if an edit has been made to the text (even if the text ends up being the same).
        // If not edit has been made, [textedit] won't send the text after hitting enter to validate, so only a onidleout or click can restore_textedit.
        restore_textedit();
    }
    setslotname(input);
}

function recall() {
	var args = arrayfromargs(arguments);
    var val, src_slot, trg_slot, interp;
    if (args.length == 1) {
        val = Math.abs(args[0]);
        src_slot = Math.floor(val);
        interp = val % 1;
        trg_slot = interp == 0 ? src_slot : src_slot + 1;
    } else if (args.length == 3) {
        src_slot = Math.abs(args[0]);
        trg_slot = Math.abs(args[1]);
        interp = Math.min(1, Math.max(0, args[2]));
    }

    var src_slot_exists = filled_slots.indexOf(src_slot) > -1;
    var trg_slot_exists = filled_slots.indexOf(trg_slot) > -1;

    if ((src_slot == 0 || src_slot_exists) || (trg_slot == 0 || trg_slot_exists )) {
        get_slot(Math.max(src_slot, trg_slot, previous_active_slot, active_slot));
        for (var i = 0; i < filled_slots.length; i++) {
            slots[filled_slots[i]].interp = -1;
        }
        if (ignore_slot_zero == 1 && src_slot == 0) {
            // Set src_slot as if we were interpolating from the last recalled preset different than 0
            // This way we can monitor which preset we come from even if we used preset 0 as intermediary preset
            if (previous_target != active_slot) {
                // If the last target preset was through interpollation or direct recall
                src_slot = previous_active_slot;
            } else {
                src_slot = active_slot;
            }
        }
        if (interp == 0.0 && src_slot_exists) {
            slots[src_slot].interp = -1;
            slots[trg_slot].interp = -1;
            is_interpolating = 0;
            if (previous_target != active_slot) {
                previous_active_slot = active_slot;
            } else if (src_slot != 0) {
                previous_active_slot = src_slot;
            } else {
                previous_active_slot = previous_target;
            }
            set_active_slot(src_slot);
            active_slot_edited = 0;
            run_edited_poll_task();
        } else if (interp == 1.0 && trg_slot_exists) {
            slots[src_slot].interp = -1;
            slots[trg_slot].interp = -1;
            is_interpolating = 0;
            previous_target = trg_slot;
            set_active_slot(trg_slot);
            active_slot_edited = 0;
            run_edited_poll_task();
        } else {
            if (src_slot_exists) slots[src_slot].interp = 1 - interp;
            if (trg_slot_exists) slots[trg_slot].interp = interp;
            is_interpolating = 1;
            active_slot = 0;
            // if (src_slot != trg_slot) {
            //     active_slot_edited = 1;
            //     cancel_edited_poll_task();
            // }
        }
        if (recall_passthrough) {
            outlet(0, "recall", src_slot, trg_slot, interp);
        }
	}
	
	mgraphics.redraw();
}

function recall_filled() {
    // Recalling preset by its number in the filled_slots list. Useful when used menu_mode 2
    var args = arrayfromargs(arguments);
    var index = args[0];
	if (index < filled_slots.length) {
        to_pattrstorage('recall', filled_slots[index]);
    }
}

function recallmulti() {
    var args = arrayfromargs(arguments);
    var interp_slots = [];
    var summed_weight = 0;

    for (var i = 0; i < filled_slots.length; i++) {
        slots[filled_slots[i]].interp = -1;
    }
    
    for (var i = 0; i < args.length; i++) {
        var slot = Math.floor(args[i]);
        if (!(slot >= 0)) continue;
        get_slot(slot);
        var weight = args[i] % 1.;
        if (weight == 0) weight = 1;
        summed_weight += weight;
        interp_slots.push([slot, weight]);
    }

    for (var i = 0; i < interp_slots.length; i++) {
        var nb = interp_slots[i][0];
        if (slots[nb].filled === true) {
            interp_slots[i][1] /= summed_weight;
        }  else {
            interp_slots[i][1] = -1;
        }
        slots[nb].interp = interp_slots[i][1];
    }

    is_interpolating = 1;
    active_slot_edited = 0;
    run_edited_poll_task();
    mgraphics.redraw();
}

function recallselected() {
    if (selected_slot > -1) {
        to_pattrstorage('recall', selected_slot);
    }
}

function store(v) {
    v = Math.floor(v);
    if (!(v >= 0)) return;
    get_slot(v);
    if (slots[v].lock > 0) {
        error('cannot overwrite locked slot ' + v + '\n');
    } else {
        var recalc_rows_flag = scrollable && v > slots_highest;

        selected_slot = v; // We set selected_slot without calling set_active_slot because the preset might not still exist, but its id is required by make_slotname_unique()

        var was_slot_empty = filled_slots.indexOf(v) == -1;
        if (autoname && was_slot_empty && slots[v].name === null) {
            // If storing preset in empty slot
            // Generating name
            var preset_name = format_slotname('Preset ' + v);
            slotname(v, preset_name);
            to_pattrstorage("slotname", v, preset_name);
        }

        if (metadata_pattr) {
            if (was_slot_empty) {
                // If storing preset in empty slot
                // Generating uid
                if (use_uid) {
                    slots[v].uid = generateUID();
                }
                slots[v].init_color();
                if (timestamp) {
                    var date = new Date().toISOString();
                    slots[v].created = date;
                    slots[v].modified = date;
                }
            } else {
                if (timestamp) {
                    var date = new Date().toISOString();
                    slots[v].modified = date;
                }
            }

            // Updating metadata in pattr object before storing in pattrstorage
            metadata_pattr.message(slots[v].export_metadata());
            // Metadata for this slot is now known, no need to fetch it back on the next slotlist
            slots[v].meta_loaded = true;
        }

        to_pattrstorage("store", v);
        to_pattrstorage("getslotlist");

        active_slot_edited = 0;
        run_edited_poll_task();

        if (is_interpolating) {
            for (var i = 0; i < filled_slots.length; i++) {
                slots[filled_slots[i]].interp = -1;
            }
            is_interpolating = 0;
        }

        if (recalc_rows_flag) {
            calc_rows_columns();
        } else {
            paint_base();
        }
        
        if (!(ignore_slot_zero && v === 0)) {
            set_active_slot(v);
        }

        if (store_passthrough) {
            outlet(0, "store", v);
        }
        if (v) {
            // We writagain only if stored preset is > 0
            trigger_writeagain();
        }
    }
}

function storeselected() {
    if (selected_slot > -1) {
        store(selected_slot);
    }
}

function setlock(v) {
    lock(selected_slot, v);
}

function lock() {
    var args = arrayfromargs(arguments);
    if (args.length == 2) {
        to_pattrstorage("lock", args[0], args[1]);
        to_pattrstorage("getlockedslots");
        if (!is_dragging && !is_moving) {
            outlet(0, "lock", args[0], args[1]);
            update_filled_slots_dict();
            trigger_writeagain();
            if (layout == 1) {
                paint_base();
            } else if (layout == 0) {
                mgraphics.redraw();
            }
        }
    }
}

function lockedslots() {
    var locked_slots = arrayfromargs(arguments);
    for (var i = 1; i < slots.length; i++) {
        slots[i].lock = 0;
    }
    if (locked_slots.length) {
        for (var i = 0; i < locked_slots.length; i++) {
            get_slot(locked_slots[i]).lock = 1;
            if (locked_slots[i] == selected_slot) {
                select(selected_slot);
            }
        } 
    }
}

function move() {
    var args = arrayfromargs(arguments);
    if (args.length < 2) return;
    var src_slot = Math.floor(args[0]); // Preset to move
    var dst_slot = Math.floor(args[1]); // Destination slot
    if (src_slot < 1 || dst_slot < 1 || src_slot == dst_slot || !(src_slot <= slots_highest && dst_slot <= slots_count_display) || slots[src_slot].filled === false) {
        return;
    }
    is_moving = 1;

    var cur_active_slot = active_slot;
    var cur_prev_active_slot = previous_active_slot;
    var cur_selected_slot = selected_slot;
    var offset = ((dst_slot <= src_slot) && slots[dst_slot].filled) ? 1 : 0;
    var offset_others = slots[dst_slot].filled === true ? 1 : 0;
    var src_slot_lock = slots[src_slot].lock;
    var recalc_rows_flag = 0;

    // If the slot we wan to drag is locked, we need to temporarily unlock it.
    if (src_slot_lock) {
        lock(src_slot, 0);
    }
    // If new slot is empty we just move the drag preset here. If it's not, we move al next slots to the right
    if (slots[dst_slot].filled === true) {
        if (slots_highest == slots_count_display) {
            // If there's a stored preset in the last displayed slot, it will be pushed to a new row at insert, so we need to add a new row at redraw
            recalc_rows_flag = 1;
        }
        to_pattrstorage("insert", dst_slot);
    }
    
    to_pattrstorage("copy", src_slot + offset, dst_slot);
    to_pattrstorage("delete", src_slot + offset);

    // All this just to keep trace of the active and previous active slots
    if (cur_active_slot == src_slot) {
        active_slot = dst_slot;
    } else if (dst_slot == cur_active_slot) {
        active_slot = cur_active_slot + 1;
    } else if (cur_active_slot > dst_slot) {
        active_slot += offset_others;
    }
    if (cur_prev_active_slot == src_slot) {
        previous_active_slot = dst_slot;
    } else if (cur_prev_active_slot == dst_slot){
        previous_active_slot = cur_prev_active_slot + 1;
    } else if (cur_prev_active_slot > dst_slot) {
        previous_active_slot += offset_others;
    }
    if (cur_selected_slot == src_slot) {
        selected_slot = dst_slot;
    } else if (dst_slot == cur_selected_slot) {
        selected_slot = cur_selected_slot + 1;
    } else if (cur_selected_slot > dst_slot) {
        selected_slot += offset_others;
    }

    slots_clear();
    to_pattrstorage("getslotlist");
    
    // If the dragged slot was locked, relock it.
    if (src_slot_lock) {
        lock(dst_slot, 1);
    }

    to_pattrstorage("getlockedslots");

    outlet(0, "move", src_slot, dst_slot);
    is_moving = 0;
    if (is_dragging) {
        is_dragging = 0;
        drag_slot = -1; 
    }

    if (recalc_rows_flag) {
        calc_rows_columns();
    } else {
        paint_base();
    }
    trigger_writeagain();
}

function write() {
    var args = arrayfromargs(arguments);
    if (is_writing) {
        is_writing = 0;
        var filename = args[0];
        var state = args[1];
        if (state) {
            post(pattrstorage_name + ' pattrstorage: ' + filename + ' updated\n');
        } else {
            error(pattrstorage_name + ': error while writing ' + filename + '\n');
        }
    } else {
        if (args.length < 2) {
            error("Send your write messages directly to the pattrstorage instead.\n");
        }
    }
}

function read() {
    var args = arrayfromargs(arguments);
    var state = args[1];
    if (state) {
        pattrstorage(pattrstorage_name);
    }
}

// Given that v8ui has a new read method that cannot be overriden, we need to use [substitute read readfile] between [pattrstorage] and [tc.prest]
function readfile(f, s) {
    read(f, s);
}

function resolvealias(alias, client) {
    if (alias === waiting_for_alias) {
        if (waiting_for_alias === 'preset_metadata') {
            if (client) {
                // All good, alias already set
                on_metadata_pattr_ready();
            } else {
                // No alias defined yet, we need to query the entire clientlist to get the correct address
                get_metadata_pattr_address();
            }
        }
    }
}

function clientlist() {
    var client = arrayfromargs(arguments)[0];
    if (is_listening_to_clientlist > 0) {
        var target = 'preset_metadata';
        // Here we look for a 'preset_metadata' client, which is can be in a sublevel of the pattr hierarchy...
        if (client.indexOf(target, client.length - target.length) !== -1) { //...hence checking the end of the client address (same as endsWith())
            metadata_pattr_address = target;
            is_listening_to_clientlist = 0;
            if (client != target) {
                // Define an alias for preset_metadata when it is not in the root pattrstorage level,
                // whatever triggered the connection (use_uid, timestamp or color_mode)
                to_pattrstorage('alias', client, 'preset_metadata');
            }
            on_metadata_pattr_ready();
        } else if (client == "done") {
            error("A [pattr preset_metadata] object has been found but seems to be invisible to the pattrstorage.\n")
            is_listening_to_clientlist = 0;
        }
    }
}

function resync() {
    set_active_slot(0);
    slots_clear();
    to_pattrstorage("getslotlist");
    to_pattrstorage("getlockedslots");
    calc_rows_columns();
}

function find_pattrstorage(name) {
    active_slot = 0;
    previous_active_slot = 0;
    selected_slot = 0;
    pattrstorage_obj = this.patcher.getnamed(name);
    if (pattrstorage_obj == null) {
        var parent_patcher = this.patcher.parentpatcher;
        pattrstorage_obj = parent_patcher == undefined ? null : this.patcher.parentpatcher.getnamed(name);
    }

    if (pattrstorage_obj != null) {
        pattrstorage_name = name;
        filled_slots_dict.name = pattrstorage_name + '_presets_dict';
        slots_clear();
        // this.patcher.hiddenconnect(pattrstorage_obj, 0, this.box, 0);
        // post('lets find presets_metata pattr for', name, '\n');
        // color_mode_candidate holds the requested color mode, which may have been restored from the patcher before the pattrstorage was found
        if (needs_metadata_pattr()) connect_to_metadata_pattr();
        if (psto_auto_link_task.running) psto_auto_link_task.cancel();
        to_pattrstorage("getslotlist");
        to_pattrstorage("getlockedslots");
    } else {
        pattrstorage_name = null;
        slots_clear();
        if (name != undefined) {
            error("Pattrstorage", name, "doesn't exist.\n");
        }
    }
}
find_pattrstorage.local = 1;

function to_pattrstorage() {
    if (pattrstorage_obj != null) {
        pattrstorage_obj.message(arrayfromargs(arguments));
    }
}

function select(v) {
    if (v <= slots_highest && slots[v].filled) {
        selected_slot = v;
        set_umenu(selected_slot);
        if (selected_slot != 0) {
            outlet(2, "set", slots[selected_slot].name);
        } else  {
            outlet(2, "set");
        }
        outlet(3, "set", slots[selected_slot].lock);
    }
}

function slots_clear() {
    slots[0].clear();
    slots[0].name = "(tmp)";
	for (var i = 1; i < slots.length; i++) {
		slots[i].clear();
	}
}
slots_clear.local = 1;

function get_slot(i) {
    // Returns slots[i], creating it (and any missing slot below it) if needed so slots[] never has holes.
    // i is expected to be a non-negative slot number.
    i = Math.floor(i);
    for (var j = slots.length; j <= i; j++) {
        slots[j] = new slot();
    }
    return slots[i];
}
get_slot.local = 1;

function get_slot_index(x, y) {
    // Returns which slot is hovered by the mouse.
    // Computed from the grid geometry: each slot's hit area
    // is the slot itself plus half the spacing around it, so cells are (slot_size + spacing) wide,
    // starting at margin - half_spacing. In list layout, x is ignored.
    var pitch = slot_size + spacing;
    var row = Math.floor((y - margin + half_spacing) / pitch);
    var col = layout === 0 ? Math.floor((x - margin + half_spacing) / pitch) : 0;
    if (row < 0 || col < 0 || col >= columns || row >= rows) {
        return -1;
    }
    var i = 1 + row * columns + col;
    return i <= true_slots_count_display ? i : -1;
}
get_slot_index.local = 1;

function set_active_slot(int) {
    if (int < 0) {
        active_slot = 0;
    } else {
        active_slot = int;
    }
    // outlet(0, "previous", previous_active_slot);
    select(active_slot);
}
set_active_slot.local = 1;

function update_umenu() {
    if (pattrstorage_obj !== null) {
        outlet(1, "clear");
        outlet(1, "setcheck", 8226);
        
        for (var i=0; i < filled_slots.length; i++) {
            var nb = filled_slots[i];
            var txt = slots[filled_slots[i]].name;
            switch(menu_mode){
                case 0:
                    outlet(1, "append", nb, txt);
                    break;
                case 1:
                    outlet(1, "append", nb);
                    break;
                case 2:
                    outlet(1, "append", txt);
                    break;
            }
        }
        set_umenu(selected_slot);
    }
}
update_umenu.local = 1;

function update_filled_slots_dict() {
    // Creates a dict containing slot id, uid, name, lock, color index and color_custom for all existing presets
    // And sends the dict name to a receive.
    // Best would be to allow for single slot updates, but for that we need to be able to know which at index of filled_slot is a slot id.
    filled_slots_dict.clear();
    var by_slot = {};
    var by_uid = {};
    for (var i = 0; i < filled_slots.length; i++) {
        var slot_index = filled_slots[i];
        var slot = slots[slot_index];
        var tmp_dict = {
            index: slot_index,                                      // Preset slot number (unique, non-persistent)
            name: slot.name,                           // Preset name (non unique, non-persistent)
            u_name: slot_index + ' | ' + slot.name,    // '3 | Third preset': (unique, non-persistent) Useful for easy preset listing and retrieving
            lock: slot.lock,                           // Preset lock state
        };
        if (color_mode > 1) {
            tmp_dict['color_index'] = slot.color_index; // Preset color index (when color_mode = 2)
            tmp_dict['color_custom'] = slot.color_custom;  // Preset color (when color_mode = 3)
        }
        if (use_uid) tmp_dict['uid'] = slot.uid; // Preset uid (unique and persistent across preset renaming, overwriting and moving) Useful for keeping track of preset across changes
        if (timestamp) {
            tmp_dict['created'] = slot.created;
            tmp_dict['modified'] = slot.modified;
        }
        by_slot[slot_index] = tmp_dict;
        if (use_uid) by_uid[slot.uid] = tmp_dict;
    }
    filled_slots_dict.setparse('by_slot', JSON.stringify(by_slot));
    if (use_uid) filled_slots_dict.setparse('by_uid', JSON.stringify(by_uid));

    var tmp_send_name = send_name == "none" ? pattrstorage_name + '_presets_dict' : send_name;
    outlet(4, 'dictionary', filled_slots_dict.name);
    messnamed(tmp_send_name, 'dictionary', filled_slots_dict.name);
}
update_filled_slots_dict.local = 1;

function set_umenu(v) {
    outlet(1, "clearchecks");
    var item = filled_slots.indexOf(v);
    outlet(1, "checkitem", item);
    outlet(1, "set", item);
}

function trigger_writeagain() {
    if (auto_writeagain && !is_dragging) {
        is_writing = 1;
        to_pattrstorage("writeagain");

    }
}
trigger_writeagain.local = 1;

function find_textedit() {
    var cords = this.box.patchcords;
    for (var c = 0; c < cords.outputs.length; c++) {
        if (cords.outputs[c].srcoutlet == 2 && cords.outputs[c].dstobject.maxclass == "textedit") {
            textedit_obj = cords.outputs[c].dstobject;
            textedit_obj.setattr('keymode', 1);
            textedit_obj.setattr('lines', 1);
            textedit_obj.setattr('nosymquotes', 1);
            textedit_obj.message('set');
            return true;
        }
    }
    return false;
}
find_textedit.local = 1;

function set_textedit(s) {
    // Store initial textedit state
    if (slots[s].lock == false && textedit_obj != null) {
        if (ui_rename) {
            textedit_initstate.presentation = textedit_obj.getattr('presentation');
            textedit_initstate.hidden = textedit_obj.getattr('hidden');
            textedit_initstate.patching_rect = textedit_obj.getattr('patching_rect');
            textedit_initstate.presentation_rect = textedit_obj.getattr('presentation_rect');
            textedit_initstate.bgcolor = textedit_obj.getattr('bgcolor');
            textedit_initstate.bordercolor = textedit_obj.getattr('bordercolor');
            textedit_initstate.textcolor = textedit_obj.getattr('textcolor');
            textedit_initstate.border = textedit_obj.getattr('border');
            textedit_initstate.fontname = textedit_obj.getattr('fontname');
            textedit_initstate.fontsize = textedit_obj.getattr('fontsize');
            textedit_initstate.fontface = textedit_obj.getattr('fontface');
            textedit_initstate.textjustification = textedit_obj.getattr('textjustification');

            // Apply new textedit state
            var pos = this.patcher.getattr("presentation") ? this.box.getattr('presentation_rect') : this.box.getattr('patching_rect');
            var h = Math.max(slot_size, font_size + 2);
            textedit_obj.setattr('bgcolor', stored_slot_color);
            textedit_obj.setattr('bordercolor', [0,0,0,0]);
            textedit_obj.setattr('textcolor', text_color);
            textedit_obj.setattr('fontsize', font_size);
            textedit_obj.setattr('fontname', font_name);
            textedit_obj.setattr('fontface', 0);
            textedit_obj.setattr('textjustification', 0);
            textedit_obj.setattr('border', 0);

            if (layout == 0) {
                textedit_obj.message('position', pos[0] + margin, pos[1] + slots[s].top + y_offset);
                textedit_obj.message('size', ui_width - (2*margin), h);
                // Only works in v8ui
                // textedit_obj.position = [pos[0] + margin, pos[1] + slots[s].top + y_offset];
                // textedit_obj.size = [ui_width - (2*margin), slot_size + 1];
            } else if (layout == 1) {
                textedit_obj.message('position', pos[0] + margin + slot_size + spacing, pos[1] + slots[s].top + y_offset);
                textedit_obj.message('size', ui_width - (2*margin + slot_size + spacing), h);
                // Only works in v8ui
                // textedit_obj.position = [pos[0] + margin + slot_size + spacing, pos[1] + slots[s].top + y_offset];
                // textedit_obj.size = [ui_width - (2*margin + slot_size + spacing), slot_size + 1];
            }
            textedit_obj.setattr('presentation', this.patcher.getattr("presentation"));
            textedit_obj.setattr('hidden', 0);
            this.patcher.bringtofront(textedit_obj);
        }
        textedit_obj.message("select");
        is_typing_name = s;
    }
}

function restore_textedit() {
    // Restore [textedit] to initial state
    if (textedit_obj != null) {
        if (ui_rename) {
            textedit_obj.setattr('bgcolor', textedit_initstate.bgcolor);
            textedit_obj.setattr('bordercolor', textedit_initstate.bordercolor);
            textedit_obj.setattr('textcolor', textedit_initstate.textcolor);
            textedit_obj.setattr('border', textedit_initstate.border);
            textedit_obj.setattr('fontname', textedit_initstate.fontname);
            textedit_obj.setattr('fontsize', textedit_initstate.fontsize);
            textedit_obj.setattr('fontface', textedit_initstate.fontface);
            textedit_obj.setattr('textjustification', textedit_initstate.textjustification);
            textedit_obj.setattr('presentation', textedit_initstate.presentation);
            textedit_obj.setattr('hidden', textedit_initstate.hidden);
            textedit_obj.setattr('patching_rect', textedit_initstate.patching_rect);
            textedit_obj.setattr('presentation_rect', textedit_initstate.presentation_rect);
            textedit_obj.message('set', slots[is_typing_name].name);
        }
        is_typing_name = false;
    }
}
restore_textedit.local = 1;

function set_modifier() {
    var sum =  cmd_hold + shift_hold * 2 + control_hold * 4 + option_hold * 8;
    var is_hovered_slot_filled = last_hovered > 0 && slots[last_hovered].filled;
    switch (sum) {
        case 2: //shift
            modifier = "store"; break;
        case 4: //ctrl
            if (is_hovered_slot_filled) {
                modifier = "rename";
            }
            break;
        case 6: //shift+control
            if (is_hovered_slot_filled) {
                modifier = "lock";
            }
            break;
        case 8: //option
            modifier = "drag_swap"; break;
        case 10: //shift+option
                modifier = "delete"; break;
        default:
            switch (click_mode) {
                case 1:
                    if (is_hovered_slot_filled) {
                        modifier = "select";
                    }
                    break;
                case 2:
                    modifier = "store"; break;
                case 3:
                    if (is_hovered_slot_filled) {
                        modifier = "delete";
                    }
                    break;
                default:
                    modifier = null; break;
            }
    }
}

// MOUSE EVENTS
function onidle(x, y, but, cmd, shift, capslock, option, ctrl)
{
    var redraw_flag = false;
    if (last_x != x || last_y != y - y_offset) {
        // post("onidle", "but", but, "cmd", cmd, "shift", shift, "capslock", capslock, "option", option, "ctrl", ctrl, '\n');
        last_x = x;
		last_y = y - y_offset;
        var cur = get_slot_index(x, y - y_offset);
		if (cur != last_hovered) {
            last_hovered = cur;
			set_modifier();
            redraw_flag = true;
		}
    }
    // jsui: modifier keys return 0 or 1
    // v8ui: up to Max 9.2.1, modifier keys return 0 or 1 (cmd), 2 (shift), 4 (ctrl), 8 (option/alt)
    if (this.box.maxclass === "v8ui") {
        shift = shift > 0 ? 1 : 0;
        ctrl = ctrl > 0 ? 1 : 0;
        option = option > 0 ? 1 : 0;
    }
    if (shift_hold != shift || option_hold != option || control_hold != ctrl || cmd_hold !== cmd) {
        cmd_hold = cmd;
        shift_hold = shift;
        control_hold = ctrl;
		option_hold = option;
        set_modifier();
        redraw_flag = true;
    }
    last_hovered_is_preset_slot = scrollable && nbslot_edit && last_hovered > (true_slots_count_display - 2) ? false : true;
    if (redraw_flag) {
        mgraphics.redraw();
    }
}
onidle.local = 1;

function onidleout(x, y)
{
    if (is_typing_name) {
        if (x <= 0 || y <= 0 || x >= ui_width || y >= ui_height) {
            restore_textedit();
        }
    }
	last_hovered = -1;
	mgraphics.redraw();
}
onidleout.local = 1;

function onclick(x, y, but, cmd, shift, capslock, option, ctrl) {
    if (scrollable && nbslot_edit) {
        // Click "-"
        if (last_hovered == true_slots_count_display - 1) {
            var tmp_min_rows = min_rows;
            setmin_rows(min_rows-1);
            y_offset = -1 * (bg_height - ui_height);
            if (tmp_min_rows != min_rows) {
                if (layout == 0) {
                    last_hovered = last_hovered - columns;
                } else {
                    last_hovered = last_hovered - 1;
                }
            }
            mgraphics.redraw();
            return
        // Click "+"
        } else if (last_hovered == true_slots_count_display) {
            var tmp_min_rows = min_rows;
            setmin_rows(min_rows+1);
            y_offset = -1 * (bg_height - ui_height);
            if (tmp_min_rows != min_rows) {
                if (layout == 0) {
                    last_hovered = last_hovered + columns;
                } else {
                    last_hovered = last_hovered + 1;
                }
            }
            mgraphics.redraw();
            return
        }
    }
    if (is_typing_name) {
        restore_textedit();
    }
    if (pattrstorage_name != null && last_hovered > -1 && last_hovered_is_preset_slot) {
        // normally onclick() never gets triggered on click release (but always === 1), but here we call onclick() with but 0 from ondrag() when the button is released and no drag happened.
        // post("click_mode", click_mode, "but", but, "cmd", cmd, "shift", shift, "capslock", capslock, "option", option, "ctrl", ctrl, '\n');
        var output = null;
        if ((drag_mode > 0 && !but) || (drag_mode === 0 && but)) {
            if (modifier === null && click_mode === 0 && slots[last_hovered].filled) {
                output = "recall";
            } else {
                output = modifier;
            }
        }
        if (output === "recall" && recall_passthrough == false) {
            // if recall_passthrough == true, send the recall message to pattrstorage directly
            outlet(0, 'recall', last_hovered);
        } else if (output === "store") {
            if (store_passthrough) {
                store(last_hovered);
            } else {
                outlet(0, 'store', last_hovered);
            }
        } else if (output === "select") {
            select(last_hovered);
            mgraphics.redraw();
        } else if (output === "lock") {
            lock(last_hovered, 1 - slots[last_hovered].lock);
            if (selected_slot === last_hovered) {
                outlet(3, "set", slots[last_hovered].lock);
            }
        } else if (output === "rename") {
            if (!textedit_obj) {
                find_textedit();
            }
            if (textedit_obj) {
                select(last_hovered);
                set_textedit(last_hovered);
            } else {
                error('No textedit connected to tc.preset third outlet.\n');
            }
        } else if (output !== null){
            to_pattrstorage(output, last_hovered);
        }
        set_modifier();
	}
	
	last_x = x;
	last_y = y - y_offset;
}
onclick.local = 1;

function ondblclick(x,y,but,cmd,shift,capslock,option,ctrl)
{
	if (click_mode === 1 && last_hovered > -1 && pattrstorage_name != null && slots[last_hovered].filled) {
        if (recall_passthrough) {
            to_pattrstorage("recall", last_hovered);
        } else {
            outlet(0, 'recall', last_hovered);
        }
	}
	last_x = x; 
	last_y = y - y_offset;
}
ondblclick.local = 1;

function ondrag(x,y,but,cmd,shift,capslock,option,ctrl)
{
    if (pattrstorage_name != null) {
        if (is_dragging === 0 && !but) {
            // Triggering onclick() interactions when click releases if no drag happened
            onclick(x, y, 0, cmd, shift, capslock, option, ctrl);
        }
        y -= y_offset;
        if (drag_mode > 0 && !cmd && !shift && !ctrl) {
            switch (is_dragging) {
                case 0: // Not dragging yet
                    var dist_from_start = Math.sqrt((x - last_x) * (x - last_x) + (y - last_y) * (y - last_y));
                    if ((drag_mode === 1 && !option) || (drag_mode === 2 && option)) {
                        if (last_hovered > 0 && slots[last_hovered].filled === true && ((drag_mode === 1 && !option) || (drag_mode === 2 && option))) {
                            // To prevent mistakes, is_dragging is set to 1 only when dragging for more than 10 pixels
                            if (dist_from_start > 10) {
                                is_dragging = 1;
                                drag_slot = last_hovered;
                                paint_base(); // We repaint the base with the dragged slot removed from the grid
                            }
                        }
                    } else if (interp_mode > 0 && ((drag_mode === 2 && !option) || (drag_mode === 1 && option))) {
                        if (dist_from_start > 3) {
                            is_dragging = 2;
                        }
                    }
                    break;
                case 1: // Moving preset
                    last_hovered = get_slot_index(x, y);
                    last_hovered_is_preset_slot = scrollable && nbslot_edit && last_hovered > (true_slots_count_display - 2) ? false : true;
                    if (!last_hovered_is_preset_slot) {
                        last_hovered = 0;
                    }
                    if (!but) {
                        // When the button is released, the dragging ceases
                        if (last_hovered > 0 && last_hovered != drag_slot && last_hovered_is_preset_slot) {
                            move(drag_slot, last_hovered);
                        } else {
                            // Drag released but not somewhere we can throw a slot in
                            is_dragging = 0;
                            drag_slot = -1;
                            paint_base();
                        }
                    } else {
                        // Click still hold, we keep dragging
                        if (scrollable) {
                            // Auto-scroll if mouse out of bounds
                            if (y + y_offset < 0 && y - (last_y - drag_scroll) < 0) {
                                drag_scroll = 2;
                            } else if (y + y_offset > ui_height && y - (last_y - drag_scroll) > 0) {
                                drag_scroll = -2;
                            } else {
                                drag_scroll = 0;
                            }
                            y_offset += drag_scroll;
                            y_offset = Math.min(y_offset, 0);
                            y_offset = Math.max(y_offset, -1 * (bg_height - ui_height));
                        }
                        
                        mgraphics.redraw();
                    }
                    last_x = x;
                    last_y = y;
                    break;
                case 2: // Interpolating
                    if (interp_mode === 1 && last_hovered > 0) {
                        var relative_dist_from_start =
                            layout === 0 ? (x - slots[last_hovered].center.x) / (slot_size + spacing) :
                                (y - slots[last_hovered].center.y) / (slot_size + spacing);
                        var current_slot = Math.max(Math.round(last_hovered - 0.5 + relative_dist_from_start), 1);
                        var prev_filled_slot = -1;
                        var next_filled_slot = -1;
                        for (var i = 0; i < filled_slots.length; i++) {
                            var p = filled_slots[i];
                            if (p <= current_slot) {
                                if (prev_filled_slot === -1 || p > prev_filled_slot) {
                                    prev_filled_slot = p;
                                }
                            } else if (p > current_slot) {
                                if (next_filled_slot === -1 || p < next_filled_slot) {
                                    next_filled_slot = p;
                                }
                            }
                        }
                        var interp_amount = 0;
                        if (prev_filled_slot === -1) {
                            prev_filled_slot = next_filled_slot;
                            interp_amount = 1;
                        } else if (next_filled_slot === -1) {
                            next_filled_slot = prev_filled_slot;
                            interp_amount = 1;
                        } else if (prev_filled_slot > 0 && next_filled_slot > 0) {
                            interp_amount = (last_hovered + relative_dist_from_start - prev_filled_slot) / (next_filled_slot - prev_filled_slot);
                            interp_amount = Math.min(Math.max(interp_amount, 0), 1);
                        }
                        if (prev_filled_slot !== -1 || next_filled_slot !== -1) {
                            if (recall_passthrough) {
                                to_pattrstorage("recall", prev_filled_slot, next_filled_slot, interp_amount);
                            } else {
                                outlet(0, "recall", prev_filled_slot, next_filled_slot, interp_amount);
                            }
                        }
                        last_x = x;
                        last_y = y;
                        if (!but) {
                            is_dragging = 0;
                        }
                    } else if (interp_mode === 2) {
                        var nearby_slots = [];
                        var accum = 0;
                        for (var i = 0; i < filled_slots.length; i++) {
                            // Interpolating only through displayed slots;
                            if (filled_slots[i] <= slots_count_display) {
                                var s_pos = slots[filled_slots[i]].center;
                                var dist_from_mouse = Math.sqrt((x - s_pos.x) * (x - s_pos.x) + (y - s_pos.y) * (y - s_pos.y)) / (slot_size + spacing);
                                var interp_factor = Math.exp(-Math.pow(dist_from_mouse / (0.5 * interp_multi_radius), 2));
                                if (interp_factor > 0.01) {
                                    nearby_slots.push([filled_slots[i], interp_factor]);
                                    accum += interp_factor;
                                }
                            }
                        }
                        for (var i = 0; i < nearby_slots.length; i++) {
                            nearby_slots[i] = nearby_slots[i][0] + Math.min(nearby_slots[i][1] / accum, 0.999);
                        }
                        if (nearby_slots.length) {
                            var args = ["recallmulti"].concat(nearby_slots);
                            // .apply(nul, args): ES5 notation for spread operator ...args
                            if (recall_passthrough) {
                                to_pattrstorage.apply(null, args);
                                recallmulti.apply(null, nearby_slots);
                            }
                            outlet(0, args);
                        }
                        last_x = x;
                        last_y = y;
                        if (!but) {
                            is_dragging = 0;
                        }
                    }
                    break;
            }
            if (!but) {
                // When the click releases, we force onidle() to compute currently hovered slot
                last_x += 1;
                onidle(x, y + y_offset, but, cmd, shift, capslock, option, ctrl);
            }
        }
    }
}
ondrag.local = 1;

function onwheel(x, y, wheel_inc_x, wheel_inc_y, cmd, shift, caps, opt, ctrl)
{
    if (scrollable) {
        y_offset += wheel_inc_y * 100.0;
        y_offset = Math.min(y_offset, 0);
        y_offset = Math.max(y_offset, -1 * (bg_height - ui_height));
        mgraphics.redraw();
    }
}
onwheel.local = 1;

// RESIZING
function onresize(w,h)
{
    ui_width = w;
    ui_height = h;
    var changed = calc_rows_columns("resize");
    if (changed) {
        to_pattrstorage("getslotlist");
        paint_base();
    }
}
onresize.local = 1;

// 64x64 is the default jsui size. We use that to know if the object has just been created,
// in which case we resize it to a more convenient size to start with.
if (ui_width == 64 && ui_height == 64) {
    box.setboxattr("patching_rect", box.rect[0], box.rect[1], 130, 58);
    box.setboxattr("presentation_rect", box.rect[0], box.rect[1], 130, 58);
}
// Allows for dynamic resizing even in presentation mode (addressing the limitation of onresize() in jsui)
if (is_jsui) {
    var pres_rect = new MaxobjListener(this.box,"presentation_rect",get_prect);
}
function get_prect(prect) {
    // post(this.patcher.wind.assoc.getattr("globalpatchername") == max.frontpatcher.wind.assoc.getattr("globalpatchername") ? 1 : 0, "\n")
    onresize(prect.value[2], prect.value[3], "from_maxobjlistener");
}
get_prect.local = 1;

function notifydeleted(){
    if (poll_edited_task.valid) {
        poll_edited_task.freepeer();
    }
    if (psto_auto_link_task.valid) {
        psto_auto_link_task.freepeer();
    }

    if (init_tsk && init_tsk.valid) {
        init_tsk.cancel();
        init_tsk.freepeer();
    }
    // Only exists in jsui. Stop listening to the box that's being deleted.
    if (pres_rect) {
        pres_rect.silent = 1;
        if (typeof pres_rect.freepeer === "function") {
            pres_rect.freepeer();
        }
        pres_rect = null;
    }
    // Release the named dictionary holding the presets list
    if (filled_slots_dict) {
        filled_slots_dict.freepeer();
    }
}

// ATTRIBUTES DECLARATION
// If loaded in JSUI, only the first 4 arguments passed in declareattribute() will be used (no attribute styling). V8UI will also use the latest object argument.
declareattribute("pattrstorage", "getpattrstorage","setpattrstorage", 1, {type: "symbol", label: "Pattrstorage"});
function getpattrstorage() {
    if (pattrstorage_name == null) {
        return ""
    } else {
	    return pattrstorage_name;
    }
}
getpattrstorage.local = 1;

function setpattrstorage(v){
    // This method is called for the first time when the patch is loading, before the loadbang (not all objects are instanciated yet)
    // With v being the value stored whithin the patcher
    if (v == null || v == 0 || v == "" || (typeof v === "string" && v.lastIndexOf('#') === 0)) {
        pattrstorage_name = null;
        pattrstorage_obj = null;
    } else  {
        pattrstorage_name = arrayfromargs(arguments)[0];
    }
    if (has_loaded) {
        do_loadbang();
    }
}
setpattrstorage.local = 1;

declareattribute("bubblesize", "getslotsize", "setslotsize", 1, {type: "long", default: 14, label: "Slot Size", category: "Appearance"});
function getslotsize() {
	return slot_size;
}
getslotsize.local = 1;
function setslotsize(v){
    if (arguments.length) {
        slot_size = Math.max(2, v);
    } else {
        slot_size = 14;
    }
	calc_rows_columns();
}
setslotsize.local = 1;

declareattribute("slot_round", null, "setslotround", 1, {type: "long", default: 0, label: "Slot Round", category: "Appearance"});
function setslotround(v){
    if (arguments.length) {
        slot_round = Math.max(0, Math.min(slot_size, v));
    } else {
        slot_round = 0;
    }
    slot_round_ratio = slot_round / slot_size;
	calc_rows_columns();
}
setslotround.local = 1;

declareattribute("margin", null, "setmargin", 1, {type: "long", default: 4, label: "Margin", category: "Appearance"});
function setmargin(v){
    if (arguments.length) {
        margin = Math.max(0, v);
    } else {
        margin = 4;
    }
	calc_rows_columns();
}
setmargin.local = 1;

declareattribute("spacing", null, "setspacing", 1, {type: "long", default: 4, label: "Spacing", category: "Appearance"});
function setspacing(v){
    if (arguments.length) {
        spacing = Math.max(1, v);
    } else {
        spacing = 4;
    }
	calc_rows_columns();
}

setspacing.local = 1;

declareattribute("bgcolor", "getbgcolor", "setbgcolor", 1, {style: "rgba", label: "Background Color", category: "Appearance"});
function getbgcolor() {
	return background_color;
}
getbgcolor.local = 1;

function setbgcolor(){
    if (arguments.length == 4) {
        background_color = [arguments[0], arguments[1], arguments[2], arguments[3]];
    } else if (arguments.length == 0) {
        background_color = max.getcolor("theme_bgcolor");
    } else {
        error('bgcolor: wrong number of arguments\n');
    }
	paint_base();
}
setbgcolor.local = 1;

declareattribute("empty_slot_color", null, "setemptycolor", 1, {style: "rgba", label: "Empty Slot Color", category: "Appearance"});
function setemptycolor(){
    if (arguments.length == 4) {
        empty_slot_color = [arguments[0], arguments[1], arguments[2], arguments[3]];
    } else if (arguments.length == 0) {
        empty_slot_color = max.getcolor("theme_elementcolor");
    } else {
        error('empty_slot_color: wrong number of arguments\n');
    }
	paint_base();
}
setemptycolor.local = 1;

declareattribute("active_slot_color", null, "setactiveslotcolor", 1, {style: "rgba", label: "Active Slot Color", category: "Appearance"});
function setactiveslotcolor(){
    if (arguments.length == 4) {
        active_slot_color = [arguments[0], arguments[1], arguments[2], arguments[3]];
    } else if (arguments.length == 0) {
        active_slot_color = max.getcolor("theme_color");
    } else {
        error('active_slot_color: wrong number of arguments\n');
    }
	mgraphics.redraw();
}
setactiveslotcolor.local = 1;

declareattribute("stored_slot_color", null, "setstoredslotcolor", 1, {style: "rgba", label: "Stored Slot Color", category: "Appearance"});
function setstoredslotcolor(){
    if (arguments.length == 4) {
        stored_slot_color = [arguments[0], arguments[1], arguments[2], arguments[3]];
    } else if (arguments.length == 0) {
        stored_slot_color = max.getcolor("theme_accentcolor");
    } else {
        error('stored_slot_color: wrong number of arguments\n');
    }
	paint_base();
}
setstoredslotcolor.local = 1;

declareattribute("interp_slot_color", null, "setinterpslotcolor", 1, {style: "rgba", label: "Interpolating slot color", category: "Appearance"});
function setinterpslotcolor(){
    if (arguments.length == 4) {
        interp_slot_color = [arguments[0], arguments[1], arguments[2], arguments[3]];
    } else if (arguments.length == 0) {
        interp_slot_color = [1.0, 1.0, 1.0, 0.8];
    } else {
        error('interp_slot_color: wrong number of arguments\n');
    }
	mgraphics.redraw();
}
setinterpslotcolor.local = 1;

declareattribute("text_color", null, "settextcolor", 1, {style: "rgba", label: "Text Color", category: "Appearance"});
function settextcolor(){
    if (arguments.length == 4) {
        text_color = [arguments[0], arguments[1], arguments[2], arguments[3]];
    } else if (arguments.length == 0) {
        text_color = max.getcolor("theme_textcolor");
    } else {
        error('text_color: wrong number of arguments\n');
    }
    set_text_bg_color();
	mgraphics.redraw();
}
settextcolor.local = 1;

function set_text_bg_color() {
    text_bg_color = is_dark_color(text_color) ? [1, 1, 1, 0.5] : [0, 0, 0, 0.5];
}
set_text_bg_color.local = 1;

function is_dark_color(color) {
    return (0.299 * color[0] + 0.587 * color[1] + 0.114 * color[2]) < 0.5;
}
is_dark_color.local = 1;

declareattribute("fontsize", "getfontsize", "setfontsize", 1, {type: "float", label: "Font Size", category: "Appearance"});
function getfontsize() {
	return font_size;
}
getfontsize.local = 1;

function setfontsize(v){
    if (arguments.length) {
        font_size = Math.max(2, v);
    } else {
        font_size = 13;
    }
	if (layout == 1) {
        paint_base();
    } else {
        mgraphics.redraw();
    }
}
setfontsize.local = 1;

declareattribute("fontname", "getfontname", "setfontname", 1, {type: "symbol", label: "Font Name", category: "Appearance"});
function getfontname() {
	return font_name;
}
getfontname.local = 1;

function setfontname(v){
    if (arguments.length) {
        var fontlist = mgraphics.getfontlist();
        if (fontlist.indexOf(v) > -1) {
            font_name = v.toString();
        } else {
            error("Font not found.\n");
        }
    } else {
        font_name = 'Arial';
    }
    if (layout == 1) {
        paint_base();
    } else {
        mgraphics.redraw();
    }
}
setfontname.local = 1;

declareattribute("menu_mode", null, "setmenu_mode", 1, {style: "enumindex", enumvals: ["Preset number + name", "Preset number", "Preset name"], label: "Menu Mode"});
function setmenu_mode(v){
    if (arguments.length == 1) {
        menu_mode = Math.min(Math.max(0, parseInt(v)), 2);
        update_umenu();
    }
}
setmenu_mode.local = 1;

declareattribute("autowriteagain", "getautowriteagain", "setautowriteagain", 1, {style: "onoff", label: "Auto writeagain"});
function getautowriteagain() {
	return auto_writeagain;
}
getautowriteagain.local = 1;

function setautowriteagain(v){
	if (v == 0) {
        auto_writeagain = 0;
    } else {
        auto_writeagain = 1;
    }
}
setautowriteagain.local = 1;

declareattribute("ignoreslotzero", "getignoreslotzero", "setignoreslotzero", 1, {style: "onoff", label: "Ignore Slot 0", category: "Appearance"});
function getignoreslotzero() {
	return ignore_slot_zero;
}
getignoreslotzero.local = 1;

function setignoreslotzero(v){
	if (v == 0) {
        ignore_slot_zero = 0;
    } else {
        ignore_slot_zero = 1;
    }
}
setignoreslotzero.local = 1;

declareattribute("display_interp", null, "setdisplayinterp", 1, { style: "onoff", label: "Display Interpolations", category: "Appearance" });
function setdisplayinterp(v){
	if (v == 0) {
        display_interp = 0;
    } else {
        display_interp = 1;
    }
}
setdisplayinterp.local = 1;

declareattribute("layout", null, "setlayout", 1, {style: "enumindex", enumvals: ["Grid", "List"], label: "Layout", category: "Appearance"});
function setlayout(v){
	if (v == 0) {
        layout = 0;
    } else {
        layout = 1;
    }
    y_offset = 0;
    calc_rows_columns();
}
setlayout.local = 1;

declareattribute("scrollable", null, "setscrollable", 1, {style: "onoff", label: "Scrollable"});
function setscrollable(v){
	if (v == 0) {
        scrollable = 0;
    } else {
        scrollable = 1;
    }
    y_offset = 0;
    calc_rows_columns();
}
setscrollable.local = 1;

declareattribute("min_rows", null, "setmin_rows", 1, {type: "long", min: 1, label: "Minimum Rows"});
function setmin_rows(v){
	if (v > 0) {
        min_rows = v;
    }
    if (scrollable) {
        calc_rows_columns();   
    }
}
setmin_rows.local = 1;

declareattribute("click_mode", null, "setclick_mode", 1, { style: "enumindex", enumvals: ["Recall", "Select", "Store", "Delete"], default: 0, label: "Click Mode", paint: 1});
function setclick_mode(v) {
    var new_val = Math.min(Math.max(Math.floor(v), 0), 3);
    if (click_mode !== new_val) {
        click_mode = new_val;
        set_modifier();
    }
}

declareattribute("select_mode", null, "setselect_mode", 1, {style: "onoff", label: "Select Mode", invisible: 1});
function setselect_mode(v) {
    select_mode = v ? 1 : 0;
    if (select_mode) this.box.message("click_mode", v);
}
setselect_mode.local = 1;

declareattribute("drag_mode", null, null, 1, { style: "enumindex", enumvals: ["Disabled", "Move", "Interpolate"], default: 1, label: "Drag Mode", paint: 1 });

declareattribute("interp_mode", null, null, 1, { style: "enumindex", enumvals: ["Disabled", "In-Line Interp", "Multi Interp"], default: 1, label: "Interpolation Mode"});

declareattribute("interp_multi_radius", null, null, 1, { type: "float", min: 1, default: 1.5, label: "Interp Multi Radius" });

declareattribute("color_mode", null, "setcolor_mode", 1, {type: "long", min: 0, max: 3, style: "enumindex", enumvals: ["Classic", "Cycle", "Select", "Custom"], label: "Color Mode", category: "Appearance"});
function setcolor_mode(v){
    v = Math.floor(v);
    v = Math.max(0, Math.min(3, v));
    color_mode_candidate = v; // Requested color mode. Applied once the [pattr preset_metadata] is reachable for modes 2 and 3
    // For color modes 2 and 3 (select and custom),
    // we need to ensure there's a [pattr preset_metadata] somewhere to store the preset color
    if (v >= 2 ) {
        if (metadata_pattr == null) {
            // When restoring the attribute at patch load, the pattrstorage isn't found yet:
            // find_pattrstorage() will connect to the metadata pattr and apply the color mode later
            if (pattrstorage_obj != null) {
                connect_to_metadata_pattr();
            }
        } else if (metadata_pattr.valid) {
            color_mode = v;
            paint_base();
        } else {
            error("Connection with [pattr preset_metadata] lost\n");
            metadata_pattr = null;
        }
    } else {
        color_mode = v;
        paint_base();
    }
}
setcolor_mode.local = 1;

declareattribute("color_1", null, "setcolor1", 1, {style: "rgba", label: "Color 1", category: "Appearance"});
function setcolor1(){
    if (arguments.length == 4) {
        color_wheel(1, arguments[0], arguments[1], arguments[2], arguments[3]);
    } else if (arguments.length == 0) {
        color_wheel(1, 0.743, 0.41, 0.501, 1);
    } else {
        error('color_1: wrong number of arguments\n');
    }
}
setcolor1.local = 1;

declareattribute("color_2", null, "setcolor2", 1, {style: "rgba", label: "Color 2", category: "Appearance"});
function setcolor2(){
    if (arguments.length == 4) {
        color_wheel(2, arguments[0], arguments[1], arguments[2], arguments[3]);
    } else if (arguments.length == 0) {
        color_wheel(2, 0.679, 0.405, 0.669,1);
    } else {
        error('color_2: wrong number of arguments\n');
    }
}
setcolor2.local = 1;

declareattribute("color_3", null, "setcolor3", 1, {style: "rgba", label: "Color 3", category: "Appearance"});
function setcolor3(){
    if (arguments.length == 4) {
        color_wheel(3, arguments[0], arguments[1], arguments[2], arguments[3]);
    } else if (arguments.length == 0) {
        color_wheel(3, 0.527, 0.459, 0.756, 1);
    } else {
        error('color_3: wrong number of arguments\n');
    }
}
setcolor3.local = 1;

declareattribute("color_4", null, "setcolor4", 1, {style: "rgba", label: "Color 4", category: "Appearance"});
function setcolor4(){
    if (arguments.length == 4) {
        color_wheel(4, arguments[0], arguments[1], arguments[2], arguments[3]);
    } else if (arguments.length == 0) {
        color_wheel(4, 0.367, 0.542, 0.712, 1);
    } else {
        error('color_4: wrong number of arguments\n');
    }
}
setcolor4.local = 1;

declareattribute("color_5", null, "setcolor5", 1, {style: "rgba", label: "Color 5", category: "Appearance"});
function setcolor5(){
    if (arguments.length == 4) {
        color_wheel(5, arguments[0], arguments[1], arguments[2], arguments[3]);
    } else if (arguments.length == 0) {
        color_wheel(5, 0.283, 0.606, 0.559, 1);
    } else {
        error('color_5: wrong number of arguments\n');
    }
}
setcolor5.local = 1;

declareattribute("color_6", null, "setcolor6", 1, {style: "rgba", label: "Color 6", category: "Appearance"});
function setcolor6(){
    if (arguments.length == 4) {
        color_wheel(6, arguments[0], arguments[1], arguments[2], arguments[3]);
    } else if (arguments.length == 0) {
        color_wheel(6, 0.316, 0.616, 0.377, 1);
    } else {
        error('color_6: wrong number of arguments\n');
    }
}
setcolor6.local = 1;

declareattribute("send_name", null, "setsendname", 1, {type: "symbol", label: "Send Dictionary To"});
function setsendname(){
    if (arguments.length > 0) {
        send_name = arguments[0];
    } else {
       send_name = "none";
    }
}
setsendname.local = 1;

declareattribute("unique_names", null, "setunique_names", 1, {style: "onoff", label: "Force Unique Names"});
function setunique_names(v){
    unique_names = v > 0;
}
setunique_names.local = 1;

declareattribute("autoname", null, null, 1, { style: "onoff", label: "Autoname new presets" });

declareattribute("use_uid", null, "setuse_uid", 1, {style: "onoff", label: "Use UID"});
function setuse_uid(v){
    var new_val = v == 1 ? 1 : 0;
    if (new_val != use_uid && new_val == 1) {
        use_uid = 1;
        if (pattrstorage_obj != null) {
            if (metadata_pattr == null) {
                connect_to_metadata_pattr(); // Reloads slot list once connected
            } else {
                to_pattrstorage("getslotlist");
            }
        }
    }
    use_uid = new_val;
}
setuse_uid.local = 1;

declareattribute("timestamp", null, "settimestamp", 1, {style: "onoff", label: "Generate timestamp metadata"});
function settimestamp(v){
    var new_val = v === 1;
    if (new_val) {
        if (metadata_pattr == null) {
            if (pattrstorage_obj != null) {
                connect_to_metadata_pattr();
            }
        } else if (!metadata_pattr.valid) {
            error("Connection with [pattr preset_metadata] lost\n");
            metadata_pattr = null;
            new_val = 0;
        }
    }
    timestamp = new_val;
}
settimestamp.local = 1;

declareattribute("recall_passthrough", null, "setrecall_passthrough", 1, {style: "onoff", label: "Recall Passthrough"});
function setrecall_passthrough(v){
    recall_passthrough = v > 0;
}
setrecall_passthrough.local = 1;

declareattribute("store_passthrough", null, "setstore_passthrough", 1, {style: "onoff", label: "Store Passthrough"});
function setstore_passthrough(v){
    store_passthrough = v > 0;
}
setstore_passthrough.local = 1;

declareattribute("ui_rename", null, "setui_rename", 1, {style: "onoff", label: "Rename In UI"});
function setui_rename(v){
    ui_rename = v > 0;
    if (ui_rename) {
        find_textedit();
    }
}
setui_rename.local = 1;

declareattribute("poll_edited", null, "setpoll_edited", 1, {type: "float", min: 0, label: "Poll Edited State"});
function setpoll_edited(v){
    poll_edited = v == 0 ? 0 : Math.max(0.1, Math.abs(v));
    if (poll_edited > 0) {
        run_edited_poll_task();
    } else {
        cancel_edited_poll_task();
    }
}
setpoll_edited.local = 1;

function run_edited_poll_task() {
    if (poll_edited_task.valid && !poll_edited_task.running && poll_edited > 0 && active_slot > 0) {
        poll_edited_task.interval = poll_edited * 1000;
        poll_edited_task.repeat();
    }
}
run_edited_poll_task.local = 1;

function cancel_edited_poll_task() {
    if (poll_edited_task.valid) poll_edited_task.cancel();
}
cancel_edited_poll_task.local = 1;

function do_poll_edited() {
    if (pattrstorage_obj != null) {
        to_pattrstorage("getedited");
    }
}
do_poll_edited.local = 1;

declareattribute("edited_color", null, "setedited_color", 1, {style: "rgba", label: "Edited Dot Color", category: "Appearance"});
function setedited_color(){
    if (arguments.length == 4) {
        edited_color = [arguments[0], arguments[1], arguments[2], arguments[3]];
    } else if (arguments.length == 0) {
        edited_color = [1, 0.49, 0.263, 1];
    } else {
        error('edited_color: wrong number of arguments\n');
    }
}
setedited_color.local = 1;

function edited(v) {
    active_slot_edited = v;
    if (v == 1) {
        cancel_edited_poll_task();
        mgraphics.redraw();
    }
}

declareattribute("nbslot_edit", null, "setnbslot_edit", 1, {style: "onoff", label: "Add/remove rows of presets"});
function setnbslot_edit(v){
    nbslot_edit = v > 0;
    y_offset = 0;
    calc_rows_columns();
}
setnbslot_edit.local = 1;

// UTILITY
function post_keys(obj) {
    post('Keys of obj: ', obj, '\n');
    post(Object.keys(obj));
    post('\n');
}

// Generating a hash/UID
function generateUID()
{
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
generateUID.local = 1;
