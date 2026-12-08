/* Minimal Excel/Office stand-in for the task pane tests. Not loaded by the add-in. */
(function () {
  var sheets = {};

  function colName(index) {
    var name = "";
    var n = index;
    while (n >= 0) {
      name = String.fromCharCode(65 + (n % 26)) + name;
      n = Math.floor(n / 26) - 1;
    }
    return name;
  }

  function formatObj() {
    return {
      fill: { color: "", clear: function () {} },
      font: { color: "", bold: false },
      autofitColumns: function () {},
      rowHeight: 15,
      verticalAlignment: "Bottom"
    };
  }

  function makeRange(sheetName, row, col, rowCount, colCount) {
    var range = {
      address: sheetName + "!" + colName(col) + (row + 1),
      rowIndex: row,
      columnIndex: col,
      rowCount: rowCount,
      columnCount: colCount,
      text: [[""]],
      formulas: [[""]],
      _values: [[""]],
      format: formatObj(),
      load: function (props) { window.__excel.lastLoad = props; },
      select: function () {
        window.__excel.selection.sheet = sheetName;
        window.__excel.selection.row = row;
        window.__excel.selection.col = col;
        window.__excel.selection.rowCount = rowCount;
        window.__excel.selection.colCount = colCount;
      },
      clear: function () {},
      getCell: function (dr, dc) {
        return makeRange(sheetName, row + dr, col + dc, 1, 1);
      },
      getRangeByIndexes: function (r, c, rc, cc) {
        return makeRange(sheetName, r, c, rc, cc);
      }
    };
    Object.defineProperty(range, "values", {
      configurable: true,
      get: function () { return range._values; },
      set: function (v) {
        range._values = v;
        window.__excel.writes.push({ sheet: sheetName, row: row, col: col, values: v });
      }
    });
    Object.defineProperty(range, "worksheet", {
      configurable: true,
      get: function () { return getSheet(sheetName); }
    });
    return range;
  }

  function getSheet(name) {
    if (!sheets[name]) {
      sheets[name] = {
        name: name,
        isNullObject: false,
        visibility: "Visible",
        format: formatObj(),
        load: function () {},
        activate: function () {},
        delete: function () { delete sheets[name]; },
        getRange: function () { return makeRange(name, 0, 0, 1, 1); },
        getRangeByIndexes: function (r, c, rc, cc) { return makeRange(name, r, c, rc, cc); },
        getCell: function (r, c) { return makeRange(name, r, c, 1, 1); },
        getUsedRange: function () { return makeRange(name, 0, 0, 1, 1); },
        getUsedRangeOrNullObject: function () {
          return { isNullObject: true, load: function () {}, values: [] };
        },
        comments: {
          add: function () {},
          getItemByCell: function () { return { delete: function () {} }; }
        },
        shapes: {
          addImage: function () {
            return { left: 0, top: 0, height: 10, lockAspectRatio: false };
          }
        }
      };
    }
    return sheets[name];
  }

  function selectionRange() {
    var sel = window.__excel.selection;
    var range = makeRange(sel.sheet, sel.row, sel.col, sel.rowCount, sel.colCount);
    if (sel.address) range.address = sel.address;
    range._values = sel.values;
    range.text = sel.text;
    range.formulas = sel.formulas;
    return range;
  }

  window.__excel = {
    writes: [],
    selection: {
      sheet: "Sheet1",
      row: 0,
      col: 0,
      rowCount: 1,
      colCount: 1,
      values: [[""]],
      text: [[""]],
      formulas: [[""]]
    },
    reset: function () {
      window.__excel.writes = [];
      sheets = {};
      getSheet("Sheet1");
    }
  };
  getSheet("Sheet1");

  window.Excel = {
    SheetVisibility: { hidden: "Hidden", visible: "Visible" },
    run: function (callback) {
      return Promise.resolve(callback({
        workbook: {
          getSelectedRange: function () {
            window.__excel.lastLoad = null;
            return selectionRange();
          },
          getActiveCell: function () {
            window.__excel.lastLoad = null;
            return selectionRange();
          },
          onSelectionChanged: { add: function () {} },
          comments: { add: function () {} },
          worksheets: {
            getActiveWorksheet: function () {
              var sheet = getSheet("Sheet1");
              sheet.onSelectionChanged = sheet.onSelectionChanged || { add: function () {} };
              return sheet;
            },
            getItem: function (name) {
              if (!sheets[name]) throw new Error("Sheet not found: " + name);
              return sheets[name];
            },
            getItemOrNullObject: function (name) {
              if (!sheets[name]) return { isNullObject: true, load: function () {} };
              return sheets[name];
            },
            add: function (name) { return getSheet(name); },
            load: function () {}
          }
        },
        sync: function () {
          if (window.__excel.hangReads) return new Promise(function () {});
          var load = window.__excel.lastLoad;
          var heavy = Array.isArray(load) && load.indexOf("rowIndex") !== -1;
          if (window.__excel.failHeavy && heavy) {
            return Promise.reject(new Error("An internal error has occurred."));
          }
          if (window.__excel.failReads > 0) {
            window.__excel.failReads--;
            return Promise.reject(new Error("An internal error has occurred."));
          }
          return Promise.resolve();
        }
      }));
    }
  };

  window.Office = {
    AsyncResultStatus: { Failed: "failed", Succeeded: "succeeded" },
    EventType: {
      DocumentSelectionChanged: "DocumentSelectionChanged",
      DialogMessageReceived: "DialogMessageReceived"
    },
    onReady: function (cb) {
      Promise.resolve().then(function () { cb({ host: "Excel", platform: "Web" }); });
    },
    context: {
      host: "Excel",
      document: {
        addHandlerAsync: function () {},
        getSelectedDataAsync: function (coercion, callback) {
          var cb = typeof callback === "function" ? callback : coercion;
          if (typeof cb !== "function") return;
          if (window.__excel.selectedData == null) {
            cb({ status: "failed", error: { message: "no selection data" } });
            return;
          }
          cb({ status: "succeeded", value: window.__excel.selectedData });
        }
      },
      requirements: { isSetSupported: function () { return false; } }
    }
  };
})();
