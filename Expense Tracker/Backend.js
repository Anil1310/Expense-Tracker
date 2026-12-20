/*====================================
Expense Tracker Pro: 2026 Backend Code
// ====================================*/

// ✅ Put this at the top of your script (global constants)
const MAIN_ID = "1WK0QOkrz4c7Fl-wvkLKrH1gPODxkF3stvYajR5lVM0M";
const CONSOLIDATED_ID = "1lCkNPBkVABweit6dD-3atsP71O0qsBnbuH1rlvzqtV8";
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
let currentUser = null; // Track current user for adding items

/**
 * Strips emoji icons, pictographs, surrogate pairs, and surrounding whitespace from text.
 */
function stripEmojiIcon(text) {
    if (!text) return "";
    var str = text.toString().trim();
    // 1. Remove all surrogate pairs and unicode symbols/pictographs from start
    str = str.replace(/^[\s\uD800-\uDBFF\uDC00-\uDFFF\u2600-\u27BF\uFE00-\uFE0F\u200D\u2000-\u206F\u2B50\u231A-\u23FA\u25A0-\u25FF\u2B00-\u2BFF\u2190-\u21FF\u2300-\u23FF\u2900-\u297F]+/, '');
    // 2. Remove any remaining non-word symbols at the beginning before alphanumeric characters
    str = str.replace(/^[^\w\s"'(+\-\u0900-\u097F]+/u, '');
    try {
        str = str.replace(/^[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Emoji}\s]+/u, '');
    } catch (e) { }
    return str.trim();
}

/**II" -> "1- Food" or "1-Food").
 */
function stripEmojiFromUniqueId(uid) {
    if (!uid) return "";
    var str = uid.toString().trim();
    var m = str.match(/^(\d+\s*-\s*)(.*)$/);
    if (m) {
        return m[1] + stripEmojiIcon(m[2]);
    }
    return stripEmojiIcon(str);
}


/**
 * Logs detailed actions to the Audit__Log sheet for security and tracking.
 */
function logAction(action, details, uniqueId, user, optSs) {
    try {
        const ss = optSs || SpreadsheetApp.openById(MAIN_ID);
        let auditSheet = ss.getSheetByName("Login");

        if (!auditSheet) {
            auditSheet = ss.insertSheet("Login");
            auditSheet.appendRow(["Timestamp", "Action", "Details", "Affected ID", "User", "Ref", "Name"]);
            auditSheet.setColumnWidth(1, 150);
            auditSheet.setColumnWidth(2, 100);
            auditSheet.setColumnWidth(3, 300);
            auditSheet.setColumnWidth(4, 150);
            auditSheet.setColumnWidth(5, 100);
            auditSheet.setColumnWidth(6, 50);
            auditSheet.setColumnWidth(7, 150);
            auditSheet.getRange("A1:G1").setFontWeight("bold").setBackground("#e0e0e0");
        }

        const nameToLog = user || (currentUser ? currentUser.name : (currentUser ? currentUser.username : "System/Web"));

        auditSheet.appendRow([
            new Date(),
            action,
            details,
            uniqueId || "N/A",
            user || (currentUser ? currentUser.username : "System/Web"), // Column E: User/Username
            "", // Column F: Ref
            nameToLog // Column G: Name
        ]);

    } catch (e) {
        console.warn("logAction warning: " + e.message);
    }
}

/**
 * Serves the HTML frontend of the web app.
 * Enhanced with PWA support and data pre-loading for performance.
 */
function doGet(e) {
    const page = (e && e.parameter) ? e.parameter.page : null;

    if (page === 'manifest') {
        return HtmlService.createHtmlOutputFromFile('manifest.json')
            .setMimeType(ContentService.MimeType.JSON);
    }

    if (page === 'sw') {
        return HtmlService.createHtmlOutputFromFile('sw.js')
            .setMimeType(ContentService.MimeType.JAVASCRIPT);
    }

    if (page === 'removeDropdowns') {
        const result = removeDropdownsFromColumnE();
        return ContentService.createTextOutput(JSON.stringify(result))
            .setMimeType(ContentService.MimeType.JSON);
    }

    if (page === 'removeIcons') {
        const result = removeIconsFromColumnE();
        return ContentService.createTextOutput(JSON.stringify(result))
            .setMimeType(ContentService.MimeType.JSON);
    }

    if (page === 'cleanAllMonths' || page === 'stopIcons' || page === 'syncList' || page === 'updateList' || page === 'fixList' || page === 'cleanListIcons') {
        const result = cleanAllColumnEIconsAndStopTriggers();
        const dropResult = removeDropdownsFromColumnE();
        return ContentService.createTextOutput(JSON.stringify({ result: result, dropdownResult: dropResult }))
            .setMimeType(ContentService.MimeType.JSON);
    }

    if (page === 'readList') {
        const ss = SpreadsheetApp.openById(MAIN_ID);
        const listSheet = ss.getSheetByName("List");
        const data = listSheet.getRange(1, 1, listSheet.getLastRow(), 5).getValues();
        return ContentService.createTextOutput(JSON.stringify(data))
            .setMimeType(ContentService.MimeType.JSON);
    }

    if (page === 'updateListCategories' || page === 'populateList') {
        const result = populateListWithUserItems();
        return ContentService.createTextOutput(JSON.stringify(result))
            .setMimeType(ContentService.MimeType.JSON);
    }

    const template = HtmlService.createTemplateFromFile('Expense Tracker/Index');

    // PRE-LOAD INITIAL DATA (Faster Start)
    try {
        const now = new Date();
        const currentMonth = MONTHS[now.getMonth()];

        // Fetch data in one go
        template.initialData = JSON.stringify({
            month: currentMonth,
            monthlyData: getMonthlyData(currentMonth),
            itemsList: getItemList()
        });
    } catch (err) {
        template.initialData = null;
    }

    return template
        .evaluate()
        .setTitle('Expenses Tracker Pro')
        .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
    try {
        const request = JSON.parse(e.postData.contents);
        const handlers = {
            addEntry: (...args) => addEntry(...args),
            addItemToList: (...args) => addItemToList(...args),
            checkLogin: (...args) => checkLogin(...args),
            registerUser: (...args) => registerUser(...args),
            getRegisteredUsers: (...args) => getRegisteredUsers(...args),
            deleteEntry: (...args) => deleteEntry(...args),
            generateAndEmailPDF: (...args) => generateAndEmailPDF(...args),
            sendEmailViaGmail: (...args) => sendEmailViaGmail(...args),
            triggerGmailPermissionCheck: (...args) => triggerGmailPermissionCheck(...args),
            getAllData: (...args) => getAllData(...args),
            getConsolidatedData: (...args) => getConsolidatedData(...args),
            getEntryByUniqueId: (...args) => getEntryByUniqueId(...args),
            getGraphsData: (...args) => getGraphsData(...args),
            getItemList: (...args) => getItemList(...args),
            getMonthlyData: (...args) => getMonthlyData(...args),
            getProfilePhoto: (...args) => getProfilePhoto(...args),
            getSummaryData: (...args) => getSummaryData(...args),
            getTrashData: (...args) => getTrashData(...args),
            getYearlyData: (...args) => getYearlyData(...args),
            restoreEntry: (...args) => restoreEntry(...args),
            runCompleteProcess: (...args) => runCompleteProcess(...args),
            saveProfilePhoto: (...args) => saveProfilePhoto(...args),
            cleanAllColumnEIconsAndStopTriggers: (...args) => cleanAllColumnEIconsAndStopTriggers(...args),
            updateAllListCategories: (...args) => updateAllListCategories(...args),
            updateEntry: (...args) => updateEntry(...args),
            getYearlyDetailedData: (...args) => getYearlyDetailedData(...args),
            getYearlyReport: (...args) => getYearlyReport(...args),
            exportData: (...args) => exportData(...args),
            exportAllData: (...args) => exportAllData(...args),
            syncMissingNovToData: () => {
                const ss = SpreadsheetApp.openById(MAIN_ID);
                const novSheet = ss.getSheetByName("Nov");
                const dataSheet = ss.getSheetByName("Data");
                if (!novSheet || !dataSheet) return { error: "Sheets not found" };
                const novRows = novSheet.getDataRange().getValues().slice(1);
                const dataRows = dataSheet.getDataRange().getValues().slice(1);
                const dataUids = new Set(dataRows.map(r => String(r[1] || '').trim()));
                let appended = 0;
                novRows.forEach(r => {
                    const uid = String(r[1] || '').trim();
                    if (uid && !dataUids.has(uid)) {
                        dataSheet.appendRow(r);
                        dataUids.add(uid);
                        appended++;
                    }
                });
                if (appended > 0) SpreadsheetApp.flush();
                return { success: true, appended };
            },
            getSheetGids: () => {
                const ss = SpreadsheetApp.openById(MAIN_ID);
                return ss.getSheets().map(s => ({ name: s.getName(), id: s.getSheetId() }));
            },
            getNovAndDataStatus: () => {
                const ss = SpreadsheetApp.openById(MAIN_ID);
                const novSheet = ss.getSheetByName("Nov");
                const dataSheet = ss.getSheetByName("Data");
                const novLastRow = novSheet ? novSheet.getLastRow() : 0;
                const dataLastRow = dataSheet ? dataSheet.getLastRow() : 0;
                const novLastValues = (novSheet && novLastRow > 1) ? novSheet.getRange(novLastRow, 1, 1, 8).getValues()[0] : null;
                const dataLastValues = (dataSheet && dataLastRow > 1) ? dataSheet.getRange(dataLastRow, 1, 1, 8).getValues()[0] : null;
                return {
                    nov: { totalRows: novLastRow - 1, lastRow: novLastValues },
                    data: { totalRows: dataLastRow - 1, lastRow: dataLastValues }
                };
            },
            syncAllDataSheetSnFromUniqueId: () => {
                const ss = SpreadsheetApp.openById(MAIN_ID);
                const dataSheet = ss.getSheetByName("Data");
                if (!dataSheet) return { error: "Data sheet not found" };
                const data = dataSheet.getDataRange().getValues();
                let updated = 0;
                for (let i = 1; i < data.length; i++) {
                    const uid = String(data[i][1] || '').trim();
                    const match = uid.match(/^(\d+)-/);
                    if (match) {
                        const parsedSn = parseInt(match[1]);
                        if (data[i][0] !== parsedSn) {
                            dataSheet.getRange(i + 1, 1).setValue(parsedSn);
                            updated++;
                        }
                    }
                }
                SpreadsheetApp.flush();
                return { success: true, updated: updated };
            },
            syncMasterTabSerialNumbers: () => {
                try {
                    const ss = SpreadsheetApp.openById(CONSOLIDATED_ID);
                    const master = ss.getSheetByName("Master");
                    if (!master) return { error: "Master not found" };
                    const lastRow = master.getLastRow();
                    if (lastRow <= 1) return { error: "No data in Master" };
                    const data = master.getRange(2, 2, lastRow - 1, 1).getValues(); // Check Unique ID column to find actual data rows
                    let actualRows = 0;
                    for (let i = 0; i < data.length; i++) {
                        if (data[i][0] && String(data[i][0]).trim() !== "") {
                            actualRows = i + 1;
                        }
                    }
                    if (actualRows === 0) return { error: "No data rows found" };
                    const values = [];
                    for (let i = 1; i <= actualRows; i++) {
                        values.push([i]);
                    }
                    master.getRange(2, 1, actualRows, 1).setValues(values);
                    SpreadsheetApp.flush();
                    return { success: true, updated: actualRows };
                } catch (e) {
                    return { error: e.message };
                }
            },
            inspectMasterTab: () => {
                try {
                    const ss = SpreadsheetApp.openById(CONSOLIDATED_ID);
                    const master = ss.getSheetByName("Master");
                    if (!master) return { error: "Master not found" };
                    const data = master.getDataRange().getDisplayValues();
                    const sampleIndices = [1, 50, 100, 500, 1000, 2000, 3000, 4000, 4280, 4285];
                    const samples = sampleIndices.map(idx => ({ index: idx, row: data[idx] }));
                    return {
                        totalRows: data.length,
                        samples: samples
                    };
                } catch (e) {
                    return { error: e.message };
                }
            }
        };

        if (!request || typeof request.method !== "string" ||
            !Object.prototype.hasOwnProperty.call(handlers, request.method) ||
            !Array.isArray(request.args)) {
            throw new Error("Invalid or unsupported API request.");
        }

        const result = handlers[request.method](...request.args);
        return ContentService.createTextOutput(JSON.stringify({
            success: true,
            result: result === undefined ? null : result
        })).setMimeType(ContentService.MimeType.JSON);
    } catch (error) {
        console.error("Netlify API Error: " + error.message);
        return ContentService.createTextOutput(JSON.stringify({
            success: false,
            error: error.message || "Apps Script request failed."
        })).setMimeType(ContentService.MimeType.JSON);
    }
}

function include(filename) {
    return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Checks whether a user object or string represents the Admin (Anil Chahar).
 */
function isAdminUser(user) {
    if (!user) return false;
    if (typeof user === 'string') {
        const val = user.toLowerCase().trim();
        return val === 'admin' || val === 'anil' || val === 'anil chahar' || val === 'anil kumar chahar' || val === 'anil.chahar170@gmail.com';
    }
    const role = String(user.role || '').toLowerCase().trim();
    const uname = String(user.username || '').toLowerCase().trim();
    const name = String(user.name || '').toLowerCase().trim();
    return role === 'admin' ||
        uname === 'anil chahar' || uname === 'anil' || uname === 'admin' ||
        name === 'anil chahar' || name === 'anil kumar chahar';
}

/**
 * Checks whether an expense row's owner column matches the requesting user.
 */
function entryBelongsToUser(entryOwner, viewer) {
    if (!viewer) return true; // Backwards-compatible when no viewer context is passed
    if (isAdminUser(viewer)) return true; // Admin sees everything

    const owner = String(entryOwner || '').toLowerCase().trim();
    if (!owner) return false;

    const viewerUsername = (typeof viewer === 'string' ? viewer : String(viewer.username || '')).toLowerCase().trim();
    const viewerName = (typeof viewer === 'string' ? viewer : String(viewer.name || '')).toLowerCase().trim();

    if (viewerUsername && owner === viewerUsername) return true;
    if (viewerName && owner === viewerName) return true;

    // Legacy compatibility for Radhika's historical records
    if ((viewerUsername === 'radhika' || viewerName === 'radhika chahar') &&
        (owner === 'radhika' || owner === 'radhika chahar')) {
        return true;
    }

    return false;
}

/**
 * Ensures the Admin (users) sheet exists and returns it.
 */
function ensureAdminSheet(ss) {
    let adminSheet = ss.getSheetByName("Admin");
    if (!adminSheet) {
        adminSheet = ss.insertSheet("Admin");
        adminSheet.appendRow(["Username", "Password", "Name", "Role", "Email", "Last Update"]);
        adminSheet.appendRow(["Anil Chahar", "4566", "Anil Chahar", "Admin", "anil.chahar170@gmail.com", new Date()]);
        adminSheet.appendRow(["Radhika", "4566", "Radhika Chahar", "User", "aniratha32@gmail.com", new Date()]);

        const headerRange = adminSheet.getRange(1, 1, 1, 6);
        headerRange.setFontWeight("bold");
        headerRange.setBackground("#f0f0f0");

        adminSheet.setColumnWidth(1, 140);
        adminSheet.setColumnWidth(2, 120);
        adminSheet.setColumnWidth(3, 160);
        adminSheet.setColumnWidth(4, 100);
        adminSheet.setColumnWidth(5, 220);
        adminSheet.setColumnWidth(6, 160);
    }
    return adminSheet;
}

/**
 * Loads app expense data from the month tabs, the canonical storage for the web app.
 * Scoped by requestingUser: Admin (Anil Chahar) sees all data; normal users see only their own rows.
 * @param {Object|string} [requestingUser] - Optional logged-in user object {username, name, role}.
 * @returns {Object} All expenses and unique item names in report format.
 */
function getAllData(requestingUser) {
    try {
        let allExpenses = [];
        let allCategories = new Set();
        let uniqueIdSet = new Set(); // To prevent duplicates

        const ssCache = {};
        const getSS = (id) => {
            if (!ssCache[id]) {
                try {
                    ssCache[id] = SpreadsheetApp.openById(id);
                } catch (e) {
                    console.error("Error opening spreadsheet " + id + ": " + e.message);
                }
            }
            return ssCache[id];
        };

        const loadFromSource = (spreadsheetId, sheetName) => {
            try {
                const ss = getSS(spreadsheetId);
                if (!ss) return;
                const sheet = ss.getSheetByName(sheetName);
                if (!sheet || sheet.getLastRow() <= 1) return;

                const dataRange = sheet.getDataRange();
                const allValues = dataRange.getValues();
                const headers = allValues[0];
                const rawValues = allValues.slice(1);

                // Dynamically find indices based on headers
                const findIdx = (names) => {
                    for (let name of names) {
                        const idx = headers.findIndex(h => h.toString().toLowerCase().includes(name.toLowerCase()));
                        if (idx !== -1) return idx;
                    }
                    return -1;
                };

                const idxUID = findIdx(['unique', 'uid', 'id']);
                const idxSN = findIdx(['s.n', 's.no', 'sn', 'sr.no', 'sr']);
                const idxDate = findIdx(['date']);
                const idxMonth = findIdx(['month']);
                const idxItem = findIdx(['item', 'list', 'category']);
                const idxAmount = findIdx(['amount']);
                const idxRemark = findIdx(['remark', 'credit', 'ref']);
                const idxAdmin = findIdx(['admin', 'user', 'tracker']);

                rawValues.forEach((row, index) => {
                    const dateCol = idxDate !== -1 ? row[idxDate] : null;
                    const itemCol = idxItem !== -1 ? row[idxItem] : null;
                    const amtCol = idxAmount !== -1 ? row[idxAmount] : "";

                    if (dateCol && itemCol && amtCol !== "") {
                        const uid = idxUID !== -1 ? (row[idxUID] || '').toString().trim() : '';
                        const snVal = idxSN !== -1 ? row[idxSN] : null;
                        const rawDate = dateCol;
                        let dateObj;
                        let yearFromDate;
                        let formattedDate;

                        if (rawDate instanceof Date && !isNaN(rawDate.getTime())) {
                            dateObj = rawDate;
                            yearFromDate = dateObj.getFullYear();
                            formattedDate = `${MONTHS[dateObj.getMonth()]} ${dateObj.getDate()} ${yearFromDate}`;
                        } else {
                            const dateStr = rawDate.toString();
                            const dateMatch = dateStr.match(/^(\w+)\s+(\d+)(?:\s+(\d{4}))?/);
                            if (dateMatch) {
                                const monthName = dateMatch[1].substring(0, 3);
                                const day = dateMatch[2];
                                const yearFromString = dateMatch[3] || new Date().getFullYear();
                                const monthIndex = MONTHS.findIndex(m => m.toLowerCase() === monthName.toLowerCase());
                                if (monthIndex !== -1) {
                                    yearFromDate = parseInt(yearFromString);
                                    formattedDate = `${MONTHS[monthIndex]} ${day} ${yearFromDate}`;
                                } else {
                                    formattedDate = dateStr;
                                }
                            } else {
                                formattedDate = dateStr;
                            }
                        }

                        if (!yearFromDate) {
                            const yearMatch = rawDate.toString().match(/(\d{4})/);
                            yearFromDate = yearMatch ? parseInt(yearMatch[1]) : new Date().getFullYear();
                        }

                        // Filter out years older than 2021 (e.g. invalid date parsing/typos resulting in 2001)
                        if (yearFromDate < 2021) {
                            return;
                        }

                        const amount = typeof amtCol === 'number' ? amtCol : parseFloat(amtCol.toString().replace(/[^\d.-]/g, '')) || 0;

                        let monthName = idxMonth !== -1 ? (row[idxMonth] || '').toString() : '';
                        if (!monthName || !MONTHS.includes(monthName)) {
                            if (dateObj) monthName = MONTHS[dateObj.getMonth()];
                        }

                        const remarkData = idxRemark !== -1 ? (row[idxRemark] || '') : '';
                        const adminData = idxAdmin !== -1 ? (row[idxAdmin] || '') : '';

                        if (requestingUser && !entryBelongsToUser(adminData, requestingUser)) {
                            return;
                        }

                        const dedupeKey = uid ? `${uid}|${monthName}|${yearFromDate}` : `${formattedDate}|${monthName}|${itemCol.toString().trim()}|${amount.toFixed(2)}`;
                        if (uniqueIdSet.has(dedupeKey)) return;
                        uniqueIdSet.add(dedupeKey);

                        allExpenses.push([
                            formattedDate,
                            monthName,
                            itemCol,
                            amount,
                            remarkData,
                            yearFromDate.toString(),
                            adminData,
                            uid,
                            snVal
                        ]);

                        if (itemCol && itemCol.toString().trim()) {
                            allCategories.add(itemCol.toString().trim());
                        }
                    }
                });
            } catch (e) {
                console.error(`Error loading from ${sheetName} in ${spreadsheetId}: ${e.message}`);
            }
        };

        // Load from Master (All Years 2021-2026), Data sheet, and current month tabs (with automatic deduplication)
        loadFromSource(CONSOLIDATED_ID, "Master");
        loadFromSource(MAIN_ID, "Data");
        MONTHS.forEach(month => loadFromSource(MAIN_ID, month));

        // Sort by date (newest first), tie-break by S.N / UID descending
        allExpenses.sort((a, b) => {
            try {
                const dateA = parseDateString(a[0], parseInt(a[5]));
                const dateB = parseDateString(b[0], parseInt(b[5]));
                const diff = dateB - dateA;
                if (diff !== 0) return diff;

                const matchA = String(a[7] || '').match(/^(\d+)-/);
                const snA = (a[8] !== undefined && a[8] !== null && a[8] !== '' && !isNaN(parseInt(a[8])))
                    ? parseInt(a[8])
                    : (matchA ? parseInt(matchA[1]) : 0);

                const matchB = String(b[7] || '').match(/^(\d+)-/);
                const snB = (b[8] !== undefined && b[8] !== null && b[8] !== '' && !isNaN(parseInt(b[8])))
                    ? parseInt(b[8])
                    : (matchB ? parseInt(matchB[1]) : 0);

                return snB - snA;
            } catch (e) {
                return 0;
            }
        });

        const totalRows = allExpenses.length;
        return {
            allExpenses: allExpenses.map((expense, idx) => {
                const masterSn = totalRows - idx;
                return [
                    expense[0], // DATE
                    expense[1], // MONTH
                    expense[2], // ITEM LIST
                    parseFloat(expense[3]), // AMOUNT
                    expense[4], // CREDIT
                    expense[5], // YEAR
                    expense[6], // ADMIN
                    expense[7], // UID
                    masterSn    // S.N (Global Master serial number: 4284 down to 1)
                ];
            }),
            uniqueCategories: Array.from(allCategories).sort()
        };
    } catch (e) {
        return { error: e.message };
    }
}

/**
 * Formats canonical month-tab data for the All Data page.
 * @returns {Array<Array<any>>} The consolidated data or an empty array.
 */
function getConsolidatedData(requestingUser) {
    try {
        // First, get the data from getAllData which formats and scopes it properly
        const allDataResult = getAllData(requestingUser);

        if (allDataResult.error) {
            console.error("Error in getConsolidatedData:", allDataResult.error);
            return [];
        }

        // Transform the data to match the table format with S.N and Unique ID
        const totalRows = allDataResult.allExpenses.length;
        const formattedData = allDataResult.allExpenses.map((row, index) => {
            const sn = (row[8] !== undefined && row[8] !== null && row[8] !== "" && !isNaN(parseInt(row[8])))
                ? parseInt(row[8])
                : (totalRows - index);
            const itemList = row[2];
            // Generate a simple unique ID based on S.N and first word of item
            const uniqueId = row[7] || `${sn}-${itemList.split(' ')[0].replace(/[^a-zA-Z0-9]/g, '')}`;

            return [
                sn, // S.N
                uniqueId, // Unique ID
                row[0], // DATE
                row[1], // MONTH
                row[2], // ITEM LIST
                row[3], // AMOUNT
                row[4], // CREDIT
                row[6] || 'Expenses Tracker 2021' // ADMIN (use default if empty)
            ];
        });

        return formattedData;

    } catch (e) {
        console.error("Error in getConsolidatedData:", e.message);
        return { error: e.message };
    }
}

/**
* Fetches all data and calculates summary stats for a given month.
* @param {string} month - The name of the sheet (e.g., "Sep").
* @returns {Object} An object containing summary data and table rows.
*/
function getMonthlyData(month, requestingUser) {
    try {
        const ss = SpreadsheetApp.openById(MAIN_ID);
        const sheet = ss.getSheetByName(month);
        if (!sheet) {
            return {
                totalExpenses: 0,
                uniqueCategories: 0,
                daysWithExpenses: 0,
                tableData: []
            };
        }

        const dataRange = sheet.getDataRange();
        if (dataRange.getNumRows() <= 1) {
            return {
                totalExpenses: 0,
                uniqueCategories: 0,
                daysWithExpenses: 0,
                tableData: []
            };
        }

        // Single read of display values for maximum speed
        const displayValues = dataRange.getDisplayValues().slice(1);
        let totalExpenses = 0;
        const categories = new Set();
        const dates = new Set();

        const filteredValues = requestingUser
            ? displayValues.filter(row => entryBelongsToUser(row[7] || '', requestingUser))
            : displayValues;

        const tableData = filteredValues.map((row, index) => {
            const rawAmt = row[5];
            const amount = typeof rawAmt === 'number' ? rawAmt : (parseFloat(String(rawAmt).replace(/[^\d.-]/g, '')) || 0);
            totalExpenses += amount;

            const cat = row[4];
            if (cat) categories.add(cat);

            const dt = row[2];
            if (dt) dates.add(dt);

            const rowCopy = [...row];
            rowCopy[5] = amount;
            if (rowCopy.length < 8) {
                rowCopy[7] = '';
            }
            return rowCopy;
        });

        return {
            totalExpenses: totalExpenses.toFixed(2),
            uniqueCategories: categories.size,
            daysWithExpenses: dates.size,
            tableData: tableData
        };
    } catch (e) {
        return {
            error: e.message
        };
    }
}

/**
* Helper function to parse date strings
* @param {string} dateStr - Date string like "Sep 15 2025"
* @param {number} year - Year
* @returns {Date} Date object
*/
function parseDateString(dateStr, year) {
    if (!dateStr) return new Date();

    // Check if it's already a date string with year
    const dateMatch = dateStr.match(/^(\w+)\s+(\d+)(?:\s+(\d{4}))?/);
    if (dateMatch) {
        const monthName = dateMatch[1].substring(0, 3);
        const day = parseInt(dateMatch[2]);
        const yearFromString = dateMatch[3] || year || new Date().getFullYear();

        const monthIndex = MONTHS.findIndex(m =>
            m.toLowerCase() === monthName.toLowerCase()
        );

        if (monthIndex !== -1) {
            return new Date(parseInt(yearFromString), monthIndex, day);
        }
    }

    // Try standard Date parsing
    const date = new Date(dateStr);
    if (!isNaN(date.getTime())) {
        return date;
    }

    return new Date();
}

/**
* Generates a unique ID in the format "S.N-ItemList"
* @param {number} sn - The serial number
* @param {string} itemList - The item list/category
* @returns {string} The formatted unique ID
*/
function generateUniqueId(sn, itemList) {
    const clean = stripEmojiIcon(itemList);
    const cleanItem = (clean || itemList).trim();
    return `${sn}-${cleanItem}`;
}

/**
* Fetches unique item names from column B of the "List" sheet
* @returns {Array<string>} Array of unique item names
*/
function getItemList() {
    try {
        ensureListSheet();
        const ss = SpreadsheetApp.openById(MAIN_ID);
        const sheet = ss.getSheetByName("List");
        if (!sheet) {
            return [];
        }

        const dataRange = sheet.getDataRange();
        if (dataRange.getNumRows() <= 1) {
            return [];
        }

        // Get all values from column B (index 1)
        const values = dataRange.getValues();
        const itemsColumn = values.slice(1).map(row => row[1]);

        // Filter out empty values and duplicates, then sort
        const uniqueItems = [...new Set(itemsColumn.filter(item => item && item.toString().trim()))]
            .map(item => item.toString().trim())
            .sort();

        return uniqueItems;
    } catch (e) {
        Logger.log('Error in getItemList: ' + e.message);
        return [];
    }
}

/**
 * Gets all items from Column B along with their Category from Column C of 'List' sheet
 */
function getItemListWithCategories() {
    try {
        ensureListSheet();
        const ss = SpreadsheetApp.openById(MAIN_ID);
        const sheet = ss.getSheetByName("List");
        if (!sheet) {
            return { items: [], categoryMap: {} };
        }

        const dataRange = sheet.getDataRange();
        if (dataRange.getNumRows() <= 1) {
            return { items: [], categoryMap: {} };
        }

        const values = dataRange.getValues();
        const items = [];
        const categoryMap = {};

        for (let i = 1; i < values.length; i++) {
            const item = values[i][1] ? values[i][1].toString().trim() : "";
            const cat = values[i][2] ? values[i][2].toString().trim() : "";
            if (item) {
                items.push(item);
                if (cat) {
                    categoryMap[item.toLowerCase()] = cat;
                }
            }
        }

        return {
            items: [...new Set(items)].sort(),
            categoryMap: categoryMap
        };
    } catch (e) {
        Logger.log('Error in getItemListWithCategories: ' + e.message);
        return { items: [], categoryMap: {} };
    }
}

/**
* Ensures a sheet exists and has headers with proper formatting
* @param {string} sheetName - Name of the sheet
* @param {Array} headers - Array of header names
* @returns {Sheet} The sheet object
*/
function ensureSheetExists(ss, sheetName, headers) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
        sheet = ss.insertSheet(sheetName);
        sheet.appendRow(headers);

        // Format header row
        const headerRange = sheet.getRange(1, 1, 1, headers.length);
        headerRange.setFontWeight("bold");
        headerRange.setBackground("#f0f0f0");

        // Set column widths
        sheet.setColumnWidth(1, 50);  // S.N
        sheet.setColumnWidth(2, 150); // Unique ID
        sheet.setColumnWidth(3, 100); // Date
        sheet.setColumnWidth(4, 80);  // Month
        sheet.setColumnWidth(5, 200); // Item List
        sheet.setColumnWidth(6, 100); // Amount
        sheet.setColumnWidth(7, 150); // Credit & Remark
        sheet.setColumnWidth(8, 150); // Admin

        // Pre-format the amount column as number
        const amountCol = sheet.getRange(2, 6, sheet.getMaxRows() - 1, 1);
        amountCol.setNumberFormat("###0");
    }
    return sheet;
}

/**
* Ensures the Trash sheet exists with proper headers and formatting.
* @param {Spreadsheet} ss - The spreadsheet object
* @returns {Sheet} The Trash sheet
*/
function ensureTrashSheet(ss) {
    const headers = ["S.N", "Unique ID", "Date", "Month", "Item List", "Amount", "Credit & Remark", "Admin", "Deleted By", "Deleted At", "Original Month"];
    let sheet = ss.getSheetByName("Trash");
    if (!sheet) {
        sheet = ss.insertSheet("Trash");
        sheet.appendRow(headers);

        // Format header row
        const headerRange = sheet.getRange(1, 1, 1, headers.length);
        headerRange.setFontWeight("bold");
        headerRange.setBackground("#f0f0f0");

        // Set column widths
        sheet.setColumnWidth(1, 50);   // S.N
        sheet.setColumnWidth(2, 150);  // Unique ID
        sheet.setColumnWidth(3, 100);  // Date
        sheet.setColumnWidth(4, 80);   // Month
        sheet.setColumnWidth(5, 200);  // Item List
        sheet.setColumnWidth(6, 100);  // Amount
        sheet.setColumnWidth(7, 150);  // Credit & Remark
        sheet.setColumnWidth(8, 150);  // Admin
        sheet.setColumnWidth(9, 150);  // Deleted By
        sheet.setColumnWidth(10, 150); // Deleted At
        sheet.setColumnWidth(11, 120); // Original Month

        // Pre-format the amount column as number
        const amountCol = sheet.getRange(2, 6, sheet.getMaxRows() - 1, 1);
        amountCol.setNumberFormat("###0");
    }
    return sheet;
}

/**
* Adds a new expense entry or updates an existing one.
* @param {Object} entryData - The data for the new row.
* @returns {Object} A success or error message.
*/
/**
 * Stops and removes any recurring time-driven triggers (such as combine data triggers)
 * so that no background trigger runs every 1 minute.
 */
function removeAllMinuteTriggers() {
    try {
        const triggers = ScriptApp.getProjectTriggers();
        triggers.forEach(function (t) {
            if (t.getEventType() === ScriptApp.EventType.CLOCK) {
                try {
                    ScriptApp.deleteTrigger(t);
                } catch (e) {
                    Logger.log("Error removing trigger: " + e.message);
                }
            }
        });
    } catch (err) {
        Logger.log("Notice: could not inspect triggers: " + err.message);
    }
}

function parseSafeDateAndMonth(rawDate, rawMonth) {
    let date = null;
    if (rawDate instanceof Date && !isNaN(rawDate.getTime())) {
        date = rawDate;
    } else if (typeof rawDate === 'string') {
        const str = rawDate.trim();
        if (str.match(/^\d{4}-\d{1,2}-\d{1,2}$/)) {
            const parts = str.split('-');
            date = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        } else if (str.match(/^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}$/)) {
            const parts = str.split(/[\/\-]/);
            date = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
        } else {
            const parsed = new Date(str);
            if (!isNaN(parsed.getTime())) date = parsed;
        }
    }

    let monthName = (rawMonth && MONTHS.includes(rawMonth) && rawMonth !== 'All') ? rawMonth : null;
    if (date && !isNaN(date.getTime())) {
        const derivedMonth = MONTHS[date.getMonth()];
        if (derivedMonth) monthName = derivedMonth;
    }
    if (!monthName || monthName === 'All' || !MONTHS.includes(monthName)) {
        monthName = "Nov";
    }

    const year = (date && !isNaN(date.getTime())) ? date.getFullYear() : 2026;
    const day = (date && !isNaN(date.getTime())) ? date.getDate() : 16;
    const formattedDate = `${monthName} ${day}, ${year}`;

    return {
        date: date || new Date(year, MONTHS.indexOf(monthName), day),
        monthName: monthName,
        year: year,
        day: day,
        formattedDate: formattedDate
    };
}

function addEntry(entryData) {
    const lock = LockService.getScriptLock();
    try {
        lock.tryLock(5000);
    } catch (lockErr) {
        return { error: "Server busy. Please try again." };
    }

    try {
        // Check if it's an update operation
        if (entryData.uniqueId) {
            return updateEntry(entryData);
        }

        // Sanitize item list to ensure no emoji/icons are ever saved
        entryData.itemList = stripEmojiIcon(entryData.itemList);

        // Parse date and month safely
        const parsed = parseSafeDateAndMonth(entryData.date, entryData.month);
        const monthName = parsed.monthName;
        const formattedDate = parsed.formattedDate;

        const ss = SpreadsheetApp.openById(MAIN_ID);

        // 1. FIRST: Save into the target month sheet (e.g. "Nov")
        let sheet = ss.getSheetByName(monthName);
        if (!sheet) {
            sheet = ensureSheetExists(ss, monthName, ["S.N", "Unique ID", "Date", "Month", "Item List", "Amount", "Credit & Remark", "Admin"]);
        }
        const lastRow = sheet.getLastRow();

        // Convert amount to number
        const amount = parseFloat(entryData.amount) || 0;

        // 🔒 DEDUPLICATION GUARD: Prevent duplicate records from rapid multi-submits
        if (lastRow > 1) {
            const lastValues = sheet.getRange(lastRow, 1, 1, 8).getValues()[0];
            const existingSn = lastValues[0];
            const existingUid = String(lastValues[1] || '').trim();
            const existingItem = String(lastValues[4] || '').trim();
            const existingAmt = parseFloat(lastValues[5]) || 0;
            const existingUser = String(lastValues[7] || '').trim();

            if (existingItem.toLowerCase() === entryData.itemList.toLowerCase() &&
                Math.abs(existingAmt - amount) < 0.01 &&
                existingUser.toLowerCase() === (entryData.user || '').toLowerCase()) {
                console.warn(`Duplicate submission prevented for: ${existingUid}`);
                return {
                    success: true,
                    uniqueId: existingUid,
                    sn: existingSn,
                    date: formattedDate,
                    month: monthName,
                    itemList: entryData.itemList,
                    amount: amount,
                    credit: lastValues[6] || '',
                    user: entryData.user || ''
                };
            }
        }

        const sn = lastRow;
        const newUniqueId = generateUniqueId(sn, entryData.itemList);

        const newRow = [
            sn,
            newUniqueId,
            formattedDate,
            monthName,
            entryData.itemList,
            amount,  // Number
            entryData.credit || '', // Credit & Remark
            entryData.user   // Admin name
        ];

        // Append to current month sheet
        sheet.appendRow(newRow);

        // 2. SECOND: Append to consolidated "Data" sheet tab
        let consolidatedSheet = ss.getSheetByName("Data");
        if (!consolidatedSheet) {
            consolidatedSheet = ensureSheetExists(ss, "Data", ["S.N", "Unique ID", "Date", "Month", "Item List", "Amount", "Credit & Remark", "Admin"]);
        }
        consolidatedSheet.appendRow(newRow);

        // Immediate flush of Month and Data sheet so records are saved in Google Sheets within 2 seconds
        SpreadsheetApp.flush();

        // 3. THIRD: Fast append to Master tab in CONSOLIDATED_ID (All Years Master Tab)
        try {
            const masterSS = SpreadsheetApp.openById(CONSOLIDATED_ID);
            if (masterSS) {
                const masterSheet = masterSS.getSheetByName("Master");
                if (masterSheet) {
                    const masterLastRow = masterSheet.getLastRow();
                    const masterRow = [
                        masterLastRow, // Master sequential S.N
                        newUniqueId,
                        formattedDate,
                        monthName,
                        entryData.itemList,
                        amount,
                        entryData.credit || '',
                        entryData.user,
                        `Expenses Tracker ${parsed.year || 2026}`
                    ];
                    masterSheet.appendRow(masterRow);
                }
            }
        } catch (masterErr) {
            console.warn("Master sheet append warning:", masterErr);
        }

        // 5. Fast audit log passing already open ss
        const userForLog = entryData.user || (currentUser ? currentUser.username : "System/Web");
        logAction("CREATE", `Added entry: ${entryData.itemList} (${amount})`, newUniqueId, userForLog, ss);

        return {
            success: true,
            uniqueId: newUniqueId,
            sn: sn,
            date: formattedDate,
            month: monthName,
            itemList: entryData.itemList,
            amount: amount,
            credit: entryData.credit || '',
            user: entryData.user || ''
        };
    } catch (e) {
        return {
            error: e.message
        };
    } finally {
        try { lock.releaseLock(); } catch (e) { }
    }
}

/**
* Fetches an entry by its Unique ID and month.
* @param {string} uniqueId - The unique ID of the row.
* @param {string} month - The month of the entry.
* @returns {Array<any>} The row data or null if not found.
*/
function getEntryByUniqueId(uniqueId, month) {
    try {
        const ss = SpreadsheetApp.openById(MAIN_ID);
        const sheet = ss.getSheetByName(month);
        if (!sheet) return null;

        const data = sheet.getDataRange().getValues();
        const foundRow = data.find(row => String(row[1]).trim() === String(uniqueId).trim());

        if (foundRow) {
            // Format amount as number
            const formattedRow = [...foundRow];
            if (formattedRow[5]) {
                formattedRow[5] = parseFloat(formattedRow[5]) || 0;
            }
            return formattedRow;
        }

        return null;
    } catch (e) {
        return null;
    }
}

/**
* Updates an existing entry based on its Unique ID.
* @param {Object} entryData - The updated data for the row.
* @returns {Object} A success or error message.
*/
function updateEntry(entryData) {
    try {
        // Sanitize itemList and uniqueId to ensure no emoji/icons are saved
        if (entryData.itemList) entryData.itemList = stripEmojiIcon(entryData.itemList);
        if (entryData.uniqueId) entryData.uniqueId = stripEmojiFromUniqueId(entryData.uniqueId);

        // Parse date and month safely
        const parsed = parseSafeDateAndMonth(entryData.date, entryData.month);
        const monthName = parsed.monthName;
        const formattedDate = parsed.formattedDate;

        // Convert amount to number
        const amount = parseFloat(entryData.amount) || 0;

        const ss = SpreadsheetApp.openById(MAIN_ID);

        // Check if the month has changed
        // entryData.month is the OLD month (sheet), monthName is the NEW month
        if (entryData.month && entryData.month !== monthName) {
            // --- CASE 1: Month Changed (Move Entry) ---

            // 1. Add to NEW sheet FIRST (Transactional Safety)
            const newSheet = ensureSheetExists(ss, monthName, ["S.N", "Unique ID", "Date", "Month", "Item List", "Amount", "Credit & Remark", "Admin"]);
            const lastRow = newSheet.getLastRow();

            // Generate new S.N if needed, or append to end
            const sn = lastRow;

            const newRow = [
                sn, // New S.N based on new sheet
                entryData.uniqueId, // Keep same Unique ID
                formattedDate,
                monthName,
                entryData.itemList,
                amount,
                entryData.credit,
                entryData.user
            ];

            newSheet.appendRow(newRow);

            // Verify row was added (Transactional check)
            if (newSheet.getLastRow() === lastRow) {
                throw new Error("Transactional Error: Failed to write to new month sheet. Aborting delete from old sheet.");
            }

            // Number formatting is pre-applied via ensureSheetExists

            // 2. Delete from OLD sheet (Only after successful add)
            const oldSheet = ss.getSheetByName(entryData.month);
            if (oldSheet) {
                const oldData = oldSheet.getDataRange().getValues();
                const rowToDelete = oldData.findIndex(row => String(row[1]).trim() === String(entryData.uniqueId).trim());
                if (rowToDelete > -1) {
                    oldSheet.deleteRow(rowToDelete + 1);
                }
            }

            logAction("MOVE", `Moved from ${entryData.month} to ${monthName}`, entryData.uniqueId, entryData.user, ss);

        } else {
            // --- CASE 2: Month Same (Update in place) ---
            const sheet = ss.getSheetByName(entryData.month);
            if (!sheet) throw new Error(`Sheet "${entryData.month}" not found.`);

            // Get all values to find the row index
            const data = sheet.getDataRange().getValues();
            const rowIndexToUpdate = data.findIndex(row => String(row[1]).trim() === String(entryData.uniqueId).trim());

            if (rowIndexToUpdate > -1) {
                const existingOwner = data[rowIndexToUpdate][7] ? String(data[rowIndexToUpdate][7]).trim() : '';
                const actor = entryData.requestingUser || entryData.user;
                if (entryData.requestingUser && !isAdminUser(entryData.requestingUser) && !entryBelongsToUser(existingOwner, entryData.requestingUser)) {
                    return { error: "Access denied: You can only edit your own entries." };
                }
                const ownerToSave = (actor && isAdminUser(actor)) ? (entryData.user || existingOwner) : (existingOwner || entryData.user);

                const updatedRow = [
                    data[rowIndexToUpdate][0], // Keep the same S.N
                    entryData.uniqueId,
                    formattedDate,
                    monthName,
                    entryData.itemList,
                    amount,  // This is now a number
                    entryData.credit,
                    ownerToSave
                ];

                // Update the row in the month-specific sheet
                sheet.getRange(rowIndexToUpdate + 1, 1, 1, updatedRow.length).setValues([updatedRow]);

                // Number formatting is pre-applied via ensureSheetExists

                logAction("UPDATE", `Updated entry details`, entryData.uniqueId, entryData.user, ss);

            } else {
                return { error: "Entry not found in source sheet." };
            }
        }

        // --- Update Consolidated Sheet (Always Check & Update) ---
        // Use try-catch for consolidated update so it doesn't fail the main update
        let finalSn = null;
        try {
            const consolidatedSheet = ss.getSheetByName("Data");
            if (consolidatedSheet) {
                const consolidatedData = consolidatedSheet.getDataRange().getValues();
                const consolidatedRowIndex = consolidatedData.findIndex(row => String(row[1]).trim() === String(entryData.uniqueId).trim());

                finalSn = (consolidatedRowIndex > -1) ? consolidatedData[consolidatedRowIndex][0] : consolidatedSheet.getLastRow();
                const consolidatedRowValues = [
                    finalSn,
                    entryData.uniqueId,
                    formattedDate,
                    monthName,
                    entryData.itemList,
                    amount,
                    entryData.credit,
                    entryData.user
                ];

                if (consolidatedRowIndex > -1) {
                    consolidatedSheet.getRange(consolidatedRowIndex + 1, 1, 1, consolidatedRowValues.length).setValues([consolidatedRowValues]);
                }
            }
        } catch (e) {
            console.error("Consolidated update failed: " + e.message);
        }

        // --- Update Master Sheet in CONSOLIDATED_ID as well ---
        try {
            const masterSS = SpreadsheetApp.openById(CONSOLIDATED_ID);
            if (masterSS) {
                const masterSheet = masterSS.getSheetByName("Master");
                if (masterSheet) {
                    const masterLastRow = masterSheet.getLastRow();
                    if (masterLastRow > 1) {
                        const masterUids = masterSheet.getRange(1, 2, masterLastRow, 1).getValues();
                        const targetUid = String(entryData.uniqueId).trim();
                        for (let k = 1; k < masterUids.length; k++) {
                            if (String(masterUids[k][0]).trim() === targetUid) {
                                masterSheet.getRange(k + 1, 3, 1, 6).setValues([[
                                    formattedDate,
                                    monthName,
                                    entryData.itemList,
                                    amount,
                                    entryData.credit || '',
                                    entryData.user
                                ]]);
                                break;
                            }
                        }
                    }
                }
            }
        } catch (mErr) {
            console.warn("Master sheet update warning:", mErr);
        }

        // Flush all updates immediately so Google Sheets updates in real-time
        SpreadsheetApp.flush();

        return {
            success: true,
            uniqueId: entryData.uniqueId,
            sn: finalSn,
            date: formattedDate,
            month: monthName,
            itemList: entryData.itemList,
            amount: amount,
            credit: entryData.credit || '',
            user: entryData.user || ''
        };

    } catch (e) {
        return { error: e.message };
    }
}


/**
* Deletes an entry based on its Unique ID from both sheets.
* This version performs a hard delete from the current month and Data sheets.
* @param {string} uniqueId - The unique ID of the row to delete.
* @param {string} month - The sheet name.
* @returns {Object} A success or error message.
*/
function deleteEntry(uniqueId, month, user) {
    try {
        const ss = SpreadsheetApp.openById(MAIN_ID);
        const sheet = ss.getSheetByName(month);
        if (!sheet) throw new Error(`Sheet "${month}" not found.`);

        const lastRow = sheet.getLastRow();
        if (lastRow <= 1) return { error: `Entry ${uniqueId} not found in ${month} sheet.` };

        // Fast search Column B (Unique ID) only instead of reading whole sheet
        const uids = sheet.getRange(1, 2, lastRow, 1).getValues();
        const targetUid = String(uniqueId).trim();
        let rowIndexToDelete = -1;
        for (let i = 1; i < uids.length; i++) {
            if (String(uids[i][0]).trim() === targetUid) {
                rowIndexToDelete = i + 1; // 1-based index
                break;
            }
        }

        if (rowIndexToDelete > -1) {
            // Read only row data for trash
            const rowData = sheet.getRange(rowIndexToDelete, 1, 1, Math.min(8, sheet.getLastColumn())).getValues()[0];
            const rowOwner = rowData[7] ? String(rowData[7]).trim() : '';

            // Enforce ownership for non-admin users
            if (user && !isAdminUser(user) && !entryBelongsToUser(rowOwner, user)) {
                return { error: "Access denied: You can only delete your own entries." };
            }

            // Move to Trash (fast)
            try {
                let trashSheet = ss.getSheetByName("Trash");
                if (!trashSheet) {
                    trashSheet = ensureTrashSheet(ss);
                }
                const deletedByName = (typeof user === 'object' && user) ? (user.name || user.username || 'Unknown') : (user || "System/Unknown");
                const trashRow = [
                    ...rowData.slice(0, 8),
                    deletedByName,
                    new Date(),
                    month
                ];
                trashSheet.appendRow(trashRow);
            } catch (trashErr) {
                console.warn("Trash move warning:", trashErr);
            }

            sheet.deleteRow(rowIndexToDelete);

            // Fast delete from Data sheet by searching Column B only
            try {
                const consolidatedSheet = ss.getSheetByName("Data");
                if (consolidatedSheet) {
                    const dataLastRow = consolidatedSheet.getLastRow();
                    if (dataLastRow > 1) {
                        const dataUids = consolidatedSheet.getRange(1, 2, dataLastRow, 1).getValues();
                        for (let j = 1; j < dataUids.length; j++) {
                            if (String(dataUids[j][0]).trim() === targetUid) {
                                consolidatedSheet.deleteRow(j + 1);
                                break;
                            }
                        }
                    }
                }
            } catch (dataErr) {
                console.warn("Data delete warning:", dataErr);
            }

            // Fast delete from Master sheet in CONSOLIDATED_ID as well
            try {
                const masterSS = SpreadsheetApp.openById(CONSOLIDATED_ID);
                if (masterSS) {
                    const masterSheet = masterSS.getSheetByName("Master");
                    if (masterSheet) {
                        const mLastRow = masterSheet.getLastRow();
                        if (mLastRow > 1) {
                            const mUids = masterSheet.getRange(1, 2, mLastRow, 1).getValues();
                            for (let m = 1; m < mUids.length; m++) {
                                if (String(mUids[m][0]).trim() === targetUid) {
                                    masterSheet.deleteRow(m + 1);
                                    break;
                                }
                            }
                        }
                    }
                }
            } catch (mDelErr) {
                console.warn("Master delete warning:", mDelErr);
            }

            // Flush immediately so deletion appears in Google Sheets in real-time
            SpreadsheetApp.flush();

            // Log action passing existing ss
            try {
                logAction("DELETE", `Deleted record ${uniqueId} from ${month}`, uniqueId, user, ss);
            } catch (logErr) {
                console.warn("Log failed:", logErr);
            }

            return { success: true };
        }

        return { error: `Entry ${uniqueId} not found in ${month} sheet.` };
    } catch (e) {
        console.error("Delete backend error:", e);
        return { error: e.message };
    }
}

/**
 * Restores an entry from the Trash sheet back to its original month sheet.
 * (Kept for compatibility with existing Trash data)
 */
function restoreEntry(uniqueId, requestingUser) {
    try {
        const ss = SpreadsheetApp.openById(MAIN_ID);
        const trashSheet = ss.getSheetByName("Trash");
        if (!trashSheet) return { error: "Trash sheet not found." };

        const trashData = trashSheet.getDataRange().getValues();
        const rowIdx = trashData.findIndex((row, idx) =>
            idx > 0 && String(row[1]).trim() === String(uniqueId).trim()
        );

        if (rowIdx === -1) return { error: `Entry ${uniqueId} not found in Trash.` };

        const trashRow = trashData[rowIdx];
        const rowOwner = trashRow[7] ? String(trashRow[7]).trim() : '';
        if (requestingUser && !isAdminUser(requestingUser) && !entryBelongsToUser(rowOwner, requestingUser)) {
            return { error: "Access denied: You can only restore your own entries." };
        }
        const origMonth = String(trashRow[10]).trim(); // col 11 = Original Month
        const origRowData = trashRow.slice(0, 8);       // cols 1-8 = original entry
        origRowData[4] = stripEmojiIcon(origRowData[4]);

        // ── Restore to original month sheet ───────────────────────────────────
        const destSheet = ensureSheetExists(ss, origMonth, [
            "S.N", "Unique ID", "Date", "Month", "Item List",
            "Amount", "Credit & Remark", "Admin"
        ]);
        destSheet.appendRow(origRowData);

        // ── Restore to Data sheet ─────────────────────────────────────────────
        const dataSheet = ss.getSheetByName("Data");
        if (dataSheet) {
            dataSheet.appendRow(origRowData);
        }

        // ── Remove from Trash ─────────────────────────────────────────────────
        trashSheet.deleteRow(rowIdx + 1);
        SpreadsheetApp.flush();

        try {
            logAction("RESTORE", `Restored ${uniqueId} to ${origMonth}`, uniqueId, "System");
        } catch (e) { /* ignore */ }

        return { success: true, month: origMonth };

    } catch (e) {
        console.error("restoreEntry error:", e);
        return { error: e.message };
    }
}

/**
 * Returns all rows currently in the Trash sheet.
 */
function getTrashData(requestingUser) {
    try {
        const ss = SpreadsheetApp.openById(MAIN_ID);
        const trashSheet = ss.getSheetByName("Trash");
        if (!trashSheet || trashSheet.getLastRow() <= 1) return [];

        const values = trashSheet.getDataRange().getValues().slice(1); // skip header
        const filtered = requestingUser
            ? values.filter(row => entryBelongsToUser(row[7] || '', requestingUser))
            : values;
        return filtered.map(row => ({
            sn: row[0],
            uniqueId: row[1],
            date: row[2] ? row[2].toString() : "",
            month: row[3],
            item: row[4],
            amount: parseFloat(row[5]) || 0,
            credit: row[6],
            admin: row[7],
            deletedBy: row[8],
            deletedAt: row[9] ? row[9].toString() : "",
            origMonth: row[10]
        }));
    } catch (e) {
        return [];
    }
}

/**
 * Registers a new multi-user account in the "Admin" sheet with role "User".
 * @param {string} name - Full display name of the user
 * @param {string} username - Unique login username
 * @param {string} password - Account password
 * @param {string} [email] - Optional email address
 * @returns {Object} Registration result with safe user profile
 */
function registerUser(name, username, password, email) {
    const lock = LockService.getScriptLock();
    try {
        lock.tryLock(5000);
    } catch (lockErr) {
        return { success: false, message: "Server busy. Please try again." };
    }

    try {
        const cleanName = String(name || '').trim();
        const cleanUsername = String(username || '').trim();
        const cleanPassword = String(password || '').trim();
        const cleanEmail = String(email || '').trim();

        if (!cleanName || cleanName.length < 2) {
            return { success: false, message: "Please enter your full name (at least 2 characters)." };
        }
        if (!cleanUsername || cleanUsername.length < 3) {
            return { success: false, message: "Username must be at least 3 characters." };
        }
        if (!/^[a-zA-Z0-9._\-\s]+$/.test(cleanUsername)) {
            return { success: false, message: "Username can only contain letters, numbers, spaces, dots, hyphens, or underscores." };
        }
        if (!cleanPassword || cleanPassword.length < 4) {
            return { success: false, message: "Password must be at least 4 characters." };
        }

        const reserved = ['admin', 'administrator', 'anil', 'anil chahar', 'anil kumar chahar'];
        if (reserved.includes(cleanUsername.toLowerCase()) || reserved.includes(cleanName.toLowerCase())) {
            return { success: false, message: "That name or username is reserved for the administrator." };
        }

        const ss = SpreadsheetApp.openById(MAIN_ID);
        const adminSheet = ensureAdminSheet(ss);
        const values = adminSheet.getDataRange().getValues();
        const headers = values[0].map(h => h.toString().trim());
        const usernameIdx = headers.indexOf("Username") !== -1 ? headers.indexOf("Username") : 0;

        for (let i = 1; i < values.length; i++) {
            const existing = String(values[i][usernameIdx] || '').trim().toLowerCase();
            if (existing === cleanUsername.toLowerCase()) {
                return { success: false, message: "Username already exists. Please choose a different username or sign in." };
            }
        }

        adminSheet.appendRow([
            cleanUsername,
            cleanPassword,
            cleanName,
            "User",
            cleanEmail || `${cleanUsername.toLowerCase().replace(/\s+/g, '.')}@local`,
            new Date()
        ]);
        SpreadsheetApp.flush();

        try {
            logAction("REGISTER", `New user registered: ${cleanName} (${cleanUsername})`, "", cleanUsername, ss);
        } catch (e) { }

        return {
            success: true,
            username: cleanUsername,
            name: cleanName,
            role: "User",
            email: cleanEmail || `${cleanUsername.toLowerCase().replace(/\s+/g, '.')}@local`
        };
    } catch (e) {
        Logger.log('Error in registerUser: ' + e.message);
        return { success: false, message: "Registration error: " + e.message };
    } finally {
        try { lock.releaseLock(); } catch (e) { }
    }
}

/**
 * Returns the list of registered users (without passwords). Restricted to Admin (Anil Chahar).
 */
function getRegisteredUsers(requestingUser) {
    try {
        if (!isAdminUser(requestingUser)) {
            return { success: false, error: "Admin access required." };
        }
        const ss = SpreadsheetApp.openById(MAIN_ID);
        const adminSheet = ensureAdminSheet(ss);
        const values = adminSheet.getDataRange().getValues();
        if (values.length <= 1) return { success: true, users: [] };

        const headers = values[0].map(h => h.toString().trim().toLowerCase());
        const findCol = (names, fallback) => {
            for (const n of names) {
                const idx = headers.indexOf(n);
                if (idx !== -1) return idx;
            }
            return fallback;
        };
        const usernameIdx = findCol(["username", "user", "login id"], 0);
        const nameIdx = findCol(["name", "full name", "display name"], 2);
        const roleIdx = findCol(["role", "type", "access"], 3);
        const emailIdx = findCol(["email", "mail"], -1);
        const lastUpdateIdx = findCol(["last update", "last login", "updated"], 5);

        const users = values.slice(1)
            .filter(r => String(r[usernameIdx] || '').trim() !== '')
            .map(r => {
                let rawName = String(r[nameIdx] || r[usernameIdx] || '').trim();
                let rawRole = String(r[roleIdx] || 'User').trim();
                // Handle sheets where Name and Role columns were swapped (e.g. Role holds "Anil Chahar" and Name holds "Admin")
                if ((rawName.toLowerCase() === 'admin' || rawName.toLowerCase() === 'user') &&
                    rawRole.toLowerCase() !== 'admin' && rawRole.toLowerCase() !== 'user') {
                    const tmp = rawName;
                    rawName = rawRole;
                    rawRole = tmp;
                }
                return {
                    username: String(r[usernameIdx] || '').trim(),
                    name: rawName,
                    role: rawRole,
                    email: emailIdx !== -1 ? String(r[emailIdx] || '').trim() : '',
                    lastUpdate: r[lastUpdateIdx] ? r[lastUpdateIdx].toString() : ''
                };
            });

        return { success: true, users };
    } catch (e) {
        return { success: false, error: e.message };
    }
}

/**
* Authenticates users from the "Admin" sheet
* @param {string} username - The username to authenticate
* @param {string} password - The password to verify
* @returns {Object} Authentication result with user details or error message
*/
function checkLogin(username, password) {
    try {
        const cleanUsername = String(username || '').trim();
        const cleanPassword = String(password || '').trim();
        if (!cleanUsername || !cleanPassword) {
            return { success: false, message: "Please enter both username and password." };
        }

        const ss = SpreadsheetApp.openById(MAIN_ID);
        const AdminSheet = ensureAdminSheet(ss);

        const dataRange = AdminSheet.getDataRange();
        if (dataRange.getNumRows() <= 1) {
            return {
                success: false,
                message: "No users configured in the Admin sheet"
            };
        }

        // Get all user data starting from row 2 (skip header)
        const AdminData = dataRange.getValues().slice(1);
        const headers = dataRange.getValues()[0].map(h => h.toString().trim().toLowerCase());
        const findCol = (names, fallback) => {
            for (const n of names) {
                const idx = headers.indexOf(n);
                if (idx !== -1) return idx;
            }
            return fallback;
        };

        const usernameIdx = findCol(["username", "user", "login id"], 0);
        const passwordIdx = findCol(["password", "pin", "pass"], 1);
        const nameIdx = findCol(["name", "full name", "display name"], 2);
        const roleIdx = findCol(["role", "type", "access"], 3);
        const emailIdx = findCol(["email", "mail"], -1);
        const lastUpdateIdx = findCol(["last update", "last login", "updated"], 5);

        // Search for the username
        for (let i = 0; i < AdminData.length; i++) {
            const userRow = AdminData[i];
            const storedUsername = userRow[usernameIdx] ? userRow[usernameIdx].toString().trim() : "";
            const storedPassword = userRow[passwordIdx] ? userRow[passwordIdx].toString().trim() : "";
            let storedName = userRow[nameIdx] ? userRow[nameIdx].toString().trim() : storedUsername;
            let storedRole = userRow[roleIdx] ? userRow[roleIdx].toString().trim() : "User";
            if ((storedName.toLowerCase() === 'admin' || storedName.toLowerCase() === 'user') &&
                storedRole.toLowerCase() !== 'admin' && storedRole.toLowerCase() !== 'user') {
                const tmp = storedName;
                storedName = storedRole;
                storedRole = tmp;
            }
            const storedEmail = emailIdx !== -1 && userRow[emailIdx] ? userRow[emailIdx].toString().trim() : "";

            const uLower = cleanUsername.toLowerCase();
            const sLower = storedUsername.toLowerCase();
            const nLower = storedName.toLowerCase();
            const matchesUser = (sLower === uLower) ||
                (nLower === uLower) ||
                (uLower === 'admin' && (storedRole.toLowerCase() === 'admin' || sLower.includes('anil'))) ||
                (uLower === 'anil' && sLower.includes('anil')) ||
                (uLower === 'radhika' && sLower.includes('radhika'));

            if (matchesUser) {
                if (storedPassword === cleanPassword) {
                    // Update last login time
                    AdminSheet.getRange(i + 2, lastUpdateIdx + 1).setValue(new Date());

                    // Set current user
                    currentUser = {
                        username: storedUsername,
                        name: storedName,
                        role: storedRole,
                        email: storedEmail
                    };

                    return {
                        success: true,
                        name: storedName,
                        role: storedRole,
                        username: storedUsername,
                        email: storedEmail
                    };
                } else {
                    return {
                        success: false,
                        message: "Invalid password"
                    };
                }
            }
        }

        return {
            success: false,
            message: "Username not found. Please check your username or create an account."
        };

    } catch (e) {
        Logger.log('Error in checkLogin: ' + e.message);
        return {
            success: false,
            message: "Authentication error: " + e.message
        };
    }
}

function initializeSpreadsheet() {
    const ss = SpreadsheetApp.openById(MAIN_ID);

    // Create month sheets
    MONTHS.forEach(month => {
        ensureSheetExists(ss, month, ["S.N", "Unique ID", "Date", "Month", "Item List", "Amount", "Credit"]);
    });

    // Create consolidated "Data" sheet
    ensureSheetExists(ss, "Data", ["S.N", "Unique ID", "Date", "Month", "Item List", "Amount", "Credit"]);

    // Create or ensure Admin sheet exists with Last Update column
    const AdminSheet = ensureSheetExists(ss, "Admin", ["Username", "Password", "Name", "Role", "Last Update"]);

    // If the sheet was just created, add default Admin with current date
    if (AdminSheet.getLastRow() === 1) {
        AdminSheet.appendRow(["Anil Chahar", "4566", "Anil Chahar", "Admin", new Date()]);
        AdminSheet.appendRow(["Radhika", "4566", "Radhika Chahar", "User", new Date()]);
    }

    // Create or ensure List sheet exists
    ensureListSheet();

    // Create or ensure Trash sheet exists
    ensureTrashSheet(ss);

    // Delete the default sheet if it exists
    const defaultSheet = ss.getSheetByName("Sheet1");
    if (defaultSheet && ss.getSheets().length > 1) {
        ss.deleteSheet(defaultSheet);
    }
}

/**
* Ensures List sheet exists with proper structure
*/
function ensureListSheet() {
    const ss = SpreadsheetApp.openById(MAIN_ID);
    let listSheet = ss.getSheetByName("List");

    if (!listSheet) {
        listSheet = ss.insertSheet("List");
        // Add headers
        listSheet.appendRow(["ID", "Item Name", "Category", "Date Added", "Added By"]);

        // Format header
        const headerRange = listSheet.getRange(1, 1, 1, 5);
        headerRange.setFontWeight("bold");
        headerRange.setBackground("#f0f0f0");

        // Set column widths
        listSheet.setColumnWidth(1, 50);   // ID
        listSheet.setColumnWidth(2, 200);  // Item Name
        listSheet.setColumnWidth(3, 100);  // Category
        listSheet.setColumnWidth(4, 120);  // Date Added
        listSheet.setColumnWidth(5, 100);  // Added By
    }

    return listSheet;
}

/**
 * Updates Column C (Category) for all items in the 'List' sheet
 */
/**
 * Completely populates Column A (ID), Column B (Item List), and Column C (Category) in the 'List' sheet
 */
function populateListWithUserItems() {
    try {
        const ss = SpreadsheetApp.openById(MAIN_ID);
        let listSheet = ss.getSheetByName("List");
        if (!listSheet) {
            listSheet = ss.insertSheet("List");
        }

        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const formattedDate = `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

        const items = [
            [1, "AI", "Other", formattedDate, "Web App"],
            [2, "Amazon", "Shopping", formattedDate, "Web App"],
            [3, "Amazon Watches", "Shopping", formattedDate, "Web App"],
            [4, "Anya Prashan", "Festivals", formattedDate, "Web App"],
            [5, "Apple", "Food", formattedDate, "Web App"],
            [6, "Auto", "Transport", formattedDate, "Web App"],
            [7, "Axis", "Bills", formattedDate, "Web App"],
            [8, "Baby Carrier Belt", "Baby Care", formattedDate, "Web App"],
            [9, "Baby Diaper", "Baby Care", formattedDate, "Web App"],
            [10, "Baby Oil", "Baby Care", formattedDate, "Web App"],
            [11, "Baby Sleeping Cushion", "Baby Care", formattedDate, "Web App"],
            [12, "Bathroom", "Household Utilities", formattedDate, "Web App"],
            [13, "Battery", "Electronics", formattedDate, "Web App"],
            [14, "Bed", "Household Utilities", formattedDate, "Web App"],
            [15, "Belt", "Shopping", formattedDate, "Web App"],
            [16, "Bike Petrol", "Fuel", formattedDate, "Web App"],
            [17, "Bike Service", "Service", formattedDate, "Web App"],
            [18, "Birthday", "Entertainment", formattedDate, "Web App"],
            [19, "Birthday Gift", "Entertainment", formattedDate, "Web App"],
            [20, "Books", "Education", formattedDate, "Web App"],
            [21, "Bottle", "Baby Care", formattedDate, "Web App"],
            [22, "Bread", "Food", formattedDate, "Web App"],
            [23, "Bulb", "Household Utilities", formattedDate, "Web App"],
            [24, "Cake", "Food", formattedDate, "Web App"],
            [25, "Candle & Ribbon", "Entertainment", formattedDate, "Web App"],
            [26, "Car Petrol", "Fuel", formattedDate, "Web App"],
            [27, "Car Service", "Service", formattedDate, "Web App"],
            [28, "Cell", "Electronics", formattedDate, "Web App"],
            [29, "Cinema", "Entertainment", formattedDate, "Web App"],
            [30, "Close Up", "Personal Care", formattedDate, "Web App"],
            [31, "Clothing", "Shopping", formattedDate, "Web App"],
            [32, "Coffee", "Food", formattedDate, "Web App"],
            [33, "Coldrink", "Food", formattedDate, "Web App"],
            [34, "Cotton & Bandage", "Medical", formattedDate, "Web App"],
            [35, "Cover", "Shopping", formattedDate, "Web App"],
            [36, "Cradle", "Baby Care", formattedDate, "Web App"],
            [37, "Cups & Plates", "Household Utilities", formattedDate, "Web App"],
            [38, "Curd", "Food", formattedDate, "Web App"],
            [39, "Dairy", "Food", formattedDate, "Web App"],
            [40, "Decoration", "Festivals", formattedDate, "Web App"],
            [41, "Dhanteras", "Festivals", formattedDate, "Web App"],
            [42, "Diwali", "Festivals", formattedDate, "Web App"],
            [43, "Doctor Fees", "Medical", formattedDate, "Web App"],
            [44, "Durga Pooja", "Festivals", formattedDate, "Web App"],
            [45, "Electric Fan", "Electronics", formattedDate, "Web App"],
            [46, "Electric Light", "Electronics", formattedDate, "Web App"],
            [47, "Electric Switch", "Electronics", formattedDate, "Web App"],
            [48, "Engine", "Transport", formattedDate, "Web App"],
            [49, "Fair", "Entertainment", formattedDate, "Web App"],
            [50, "Fan", "Electronics", formattedDate, "Web App"],
            [51, "Fan Repair", "Household Utilities", formattedDate, "Web App"],
            [52, "Flour", "Food", formattedDate, "Web App"],
            [53, "Folding Bed", "Household Utilities", formattedDate, "Web App"],
            [54, "Food", "Food", formattedDate, "Web App"],
            [55, "Fruit", "Food", formattedDate, "Web App"],
            [56, "Ganesh Chaturthi Celebration", "Festivals", formattedDate, "Web App"],
            [57, "Gemini Pro", "Other", formattedDate, "Web App"],
            [58, "Ghajak", "Food", formattedDate, "Web App"],
            [59, "Grocery", "Food", formattedDate, "Web App"],
            [60, "Gujiya", "Food", formattedDate, "Web App"],
            [61, "Hair Color", "Personal Care", formattedDate, "Web App"],
            [62, "Hair Cut", "Personal Care", formattedDate, "Web App"],
            [63, "Holi", "Festivals", formattedDate, "Web App"],
            [64, "Home", "Household Utilities", formattedDate, "Web App"],
            [65, "Ice Cream", "Food", formattedDate, "Web App"],
            [66, "ICU Care", "Medical", formattedDate, "Web App"],
            [67, "Jewellery", "Shopping", formattedDate, "Web App"],
            [68, "Jio Fiber", "Bills", formattedDate, "Web App"],
            [69, "Juice", "Food", formattedDate, "Web App"],
            [70, "Jwellery", "Shopping", formattedDate, "Web App"],
            [71, "Kailash Mela", "Festivals", formattedDate, "Web App"],
            [72, "Karvachauth", "Festivals", formattedDate, "Web App"],
            [73, "Katha", "Festivals", formattedDate, "Web App"],
            [74, "Khoya", "Food", formattedDate, "Web App"],
            [75, "Krishna Janmasthmi", "Festivals", formattedDate, "Web App"],
            [76, "Labour Charges", "Household Utilities", formattedDate, "Web App"],
            [77, "Lighter", "Household Utilities", formattedDate, "Web App"],
            [78, "Locker", "Bills", formattedDate, "Web App"],
            [79, "Medical + Vaccination", "Medical", formattedDate, "Web App"],
            [80, "Medical Powder", "Medical", formattedDate, "Web App"],
            [81, "Medical Test", "Medical", formattedDate, "Web App"],
            [82, "Medical ₹, Apr", "Medical", formattedDate, "Web App"],
            [83, "Medicine", "Medical", formattedDate, "Web App"],
            [84, "Medicore", "Medical", formattedDate, "Web App"],
            [85, "Metro", "Transport", formattedDate, "Web App"],
            [86, "Milk", "Food", formattedDate, "Web App"],
            [87, "Mobile", "Electronics", formattedDate, "Web App"],
            [88, "Money", "Other", formattedDate, "Web App"],
            [89, "Money Distribution", "Other", formattedDate, "Web App"],
            [90, "Money Distribution & Saari", "Shopping", formattedDate, "Web App"],
            [91, "Mosquito Repellent", "Household Utilities", formattedDate, "Web App"],
            [92, "Movie", "Entertainment", formattedDate, "Web App"],
            [93, "Nagrela", "Shopping", formattedDate, "Web App"],
            [94, "Notebook", "Education", formattedDate, "Web App"],
            [95, "Office", "Household Utilities", formattedDate, "Web App"],
            [96, "Oil", "Food", formattedDate, "Web App"],
            [97, "Paneer", "Food", formattedDate, "Web App"],
            [98, "Papers", "Education", formattedDate, "Web App"],
            [99, "Pathology Test", "Medical", formattedDate, "Web App"],
            [100, "Personal Care", "Personal Care", formattedDate, "Web App"],
            [101, "Petrol", "Fuel", formattedDate, "Web App"],
            [102, "Pg", "Bills", formattedDate, "Web App"],
            [103, "Pnb Metlife", "Bills", formattedDate, "Web App"],
            [104, "Print Out", "Education", formattedDate, "Web App"],
            [105, "Radhika", "Personal Care", formattedDate, "Web App"],
            [106, "Rakhi", "Festivals", formattedDate, "Web App"],
            [107, "Reception", "Entertainment", formattedDate, "Web App"],
            [108, "Recharge", "Bills", formattedDate, "Web App"],
            [109, "Redmi Watch Strap", "Shopping", formattedDate, "Web App"],
            [110, "Rent+Security", "Bills", formattedDate, "Web App"],
            [111, "Room Rent", "Bills", formattedDate, "Web App"],
            [112, "Rudra Baby Months", "Baby Care", formattedDate, "Web App"],
            [113, "Saari", "Shopping", formattedDate, "Web App"],
            [114, "Sandals", "Shopping", formattedDate, "Web App"],
            [115, "Sanitary Pads", "Personal Care", formattedDate, "Web App"],
            [116, "Saving Razor", "Personal Care", formattedDate, "Web App"],
            [117, "SBI", "Bills", formattedDate, "Web App"],
            [118, "School", "Education", formattedDate, "Web App"],
            [119, "School Activity", "Education", formattedDate, "Web App"],
            [120, "School Activity Fees", "Education", formattedDate, "Web App"],
            [121, "School Books", "Education", formattedDate, "Web App"],
            [122, "School Dress", "Education", formattedDate, "Web App"],
            [123, "School Exam Fees", "Education", formattedDate, "Web App"],
            [124, "School Fees", "Education", formattedDate, "Web App"],
            [125, "School Fees Apr", "Education", formattedDate, "Web App"],
            [126, "School Fees Jul", "Education", formattedDate, "Web App"],
            [127, "School Fees Jun", "Education", formattedDate, "Web App"],
            [128, "School Fees May", "Education", formattedDate, "Web App"],
            [129, "School Stationary", "Education", formattedDate, "Web App"],
            [130, "School Transportation", "Education", formattedDate, "Web App"],
            [131, "Scooty Petrol", "Fuel", formattedDate, "Web App"],
            [132, "Scooty Service", "Service", formattedDate, "Web App"],
            [133, "Shoe", "Shopping", formattedDate, "Web App"],
            [134, "Shopping", "Shopping", formattedDate, "Web App"],
            [135, "Slippers", "Shopping", formattedDate, "Web App"],
            [136, "Snacks", "Food", formattedDate, "Web App"],
            [137, "Soap", "Personal Care", formattedDate, "Web App"],
            [138, "Surf Excel", "Personal Care", formattedDate, "Web App"],
            [139, "Sweets", "Food", formattedDate, "Web App"],
            [140, "Tap", "Household Utilities", formattedDate, "Web App"],
            [141, "Tap Jun 15, 2026", "Household Utilities", formattedDate, "Web App"],
            [142, "Thandai", "Food", formattedDate, "Web App"],
            [143, "Toothpaste", "Personal Care", formattedDate, "Web App"],
            [144, "Train", "Transport", formattedDate, "Web App"],
            [145, "TV", "Electronics", formattedDate, "Web App"],
            [146, "Ultrasound", "Medical", formattedDate, "Web App"],
            [147, "Vegetables", "Food", formattedDate, "Web App"],
            [148, "Vishal Mart", "Shopping", formattedDate, "Web App"],
            [149, "Walker", "Baby Care", formattedDate, "Web App"]
        ];

        // Ensure headers
        listSheet.getRange(1, 1, 1, 5).setValues([["ID", "Item List", "Category", "Date Added", "Added By"]]);

        // Clear existing data rows below header if any
        const lastRow = listSheet.getLastRow();
        if (lastRow > 1) {
            listSheet.getRange(2, 1, lastRow - 1, 5).clearContent();
        }

        // Set the unique rows
        listSheet.getRange(2, 1, items.length, 5).setValues(items);

        return {
            success: true,
            totalRows: items.length
        };
    } catch (e) {
        return {
            success: false,
            error: e.message
        };
    }
}


function updateAllListCategories() {
    return populateListWithUserItems();
}

/**
 * Infer category name based on item keywords
 */
function inferCategoryForItem(itemName) {
    if (!itemName) return "General";
    const lower = itemName.toLowerCase().trim();
    if (/rudra|baby|diaper|cushion|cradle|infant|toddler|cerelac|nan pro/i.test(lower)) return "Baby Care";
    if (/durga|pooja|puja|diwali|iwali|deepawali|deepavali|holi|karvachauth|karwa\s*chauth|karva\s*chauth|navratri|festival|mandir|temple|rakhi|katha|ganesh/i.test(lower)) return "Festivals";
    if (/school|station|book|notebook|admission|tuition|exam|paper|print\s*out/i.test(lower)) return "Education";
    if (/fan|cooler|ac|air conditioner|refrigerator|fridge|tv|television|washing machine|geyser|microwave|iron|heater|eelctic|battery|cell|switch/i.test(lower)) return "Electronics";
    if (/fruit|vegetable|food|milk|snack|grocery|juice|bread|cake|sweet|dairy|curd|paneer|coffee|oil/i.test(lower)) return "Food";
    if (/service/i.test(lower)) return "Service";
    if (/petrol|fuel|diesel|cng/i.test(lower)) return "Fuel";
    if (/auto|metro|taxi|cab|bus|train|flight|transport|engine/i.test(lower)) return "Transport";
    if (/medicine|doctor|medical|hospital|clinic|test|icu|ultrasound|sanitary|vaccin/i.test(lower)) return "Medical";
    if (/recharge|bill|wifi|fiber|electricity|rent|room rent|sbi|axis|axix|office\s*365|bulb|locker/i.test(lower)) return "Bills";
    if (/shopping|clothes|sari|saari|shirt|pant|shoes|slippers|amazon|vishal\s*mart|jewellery|nagrela|strap|cover|belt/i.test(lower)) return "Shopping";
    if (/hair|ahir|shaving|surf|soap|personal|cream|barber|salon|toothpaste|radhika/i.test(lower)) return "Personal Care";
    if (/movie|birthday|reception|fair/i.test(lower)) return "Entertainment";
    if (/home|labour|folding\s*bed|tap|lighter|cups\s*&\s*plates|repellent/i.test(lower)) return "Household Utilities";
    return "Other";
}

/**
 * Infer icon string based on item keywords
 */
function inferIconForItem(itemName) {
    return stripEmojiIcon(itemName);
}

/**
 * Automatically enriches and updates items that are missing category icons/emojis
 * or missing categories in the "List" sheet and across month sheets.
 */
function autoEnrichMissingCategoriesAndIcons(ss, listSheet, forceOverride) {
    try {
        const lastRow = listSheet.getLastRow();
        if (lastRow <= 1) return { updatedCount: 0, totalRows: 0 };

        const range = listSheet.getRange(2, 1, lastRow - 1, 5);
        const data = range.getValues();
        let sheetUpdated = false;
        let updatedCount = 0;
        const nameReplacements = {};

        const specificRules = [
            // Baby Care
            { pattern: /rudra.*celebration/i, exactName: 'Rudra Baby 6 Months Celebration', category: 'Baby Care' },
            { pattern: /radhika.*rudra/i, exactName: 'Radhika Chahar + Rudra Chahar', category: 'Baby Care' },
            { pattern: /baby.*diaper|diaper/i, exactName: 'Baby Diaper', category: 'Baby Care' },
            { pattern: /baby.*carrier|carrier.*belt/i, exactName: 'Baby Carrier Belt', category: 'Baby Care' },
            { pattern: /baby.*cushion|sleeping.*cushion/i, exactName: 'Baby Sleeping Cushion', category: 'Baby Care' },
            { pattern: /cradle/i, exactName: 'Cradle', category: 'Baby Care' },
            { pattern: /baby.*oil/i, exactName: 'Baby Oil', category: 'Baby Care' },
            { pattern: /bottle/i, exactName: 'Bottle', category: 'Baby Care' },
            { pattern: /shopping.*rudra/i, exactName: 'Shopping Rudra', category: 'Baby Care' },

            // Festivals
            { pattern: /durga.*pooja|durga.*puja|durga/i, exactName: 'Durga Pooja', category: 'Festivals' },
            { pattern: /diwali|iwali|deepawali|deepavali/i, exactName: 'Diwali', category: 'Festivals' },
            { pattern: /holi|dhuleti|rangwali/i, exactName: 'Holi', category: 'Festivals' },
            { pattern: /karvachauth|karwa.*chauth|karva.*chauth/i, exactName: 'Karvachauth', category: 'Festivals' },
            { pattern: /ganesh.*chaturthi/i, exactName: 'Ganesh Chaturthi Celebration', category: 'Festivals' },
            { pattern: /rakhi/i, exactName: 'Rakhi', category: 'Festivals' },
            { pattern: /katha.*items/i, exactName: 'Katha Items', category: 'Festivals' },
            { pattern: /^katha$|katha/i, exactName: 'Katha', category: 'Festivals' },
            { pattern: /decoration/i, exactName: 'Decoration', category: 'Festivals' },

            // Education
            { pattern: /school.*station/i, exactName: 'School Stationary', category: 'Education' },
            { pattern: /school.*book|school.*books/i, exactName: 'School Books', category: 'Education' },
            { pattern: /school.*activity.*fees/i, exactName: 'School Activity Fees', category: 'Education' },
            { pattern: /school.*activity/i, exactName: 'School Activity', category: 'Education' },
            { pattern: /school.*dress/i, exactName: 'School Dress', category: 'Education' },
            { pattern: /school.*exam/i, exactName: 'School Exam Fees', category: 'Education' },
            { pattern: /school.*fees.*apr/i, exactName: 'School Fees Apr', category: 'Education' },
            { pattern: /school.*fees.*jul/i, exactName: 'School Fees Jul', category: 'Education' },
            { pattern: /school.*fees.*jun/i, exactName: 'School Fees Jun', category: 'Education' },
            { pattern: /school.*fees.*may/i, exactName: 'School Fees May', category: 'Education' },
            { pattern: /school.*transport/i, exactName: 'School Transportation', category: 'Education' },
            { pattern: /^school$/i, exactName: 'School', category: 'Education' },
            { pattern: /notebook/i, exactName: 'Notebook', category: 'Education' },
            { pattern: /print.*out/i, exactName: 'Print Out', category: 'Education' },
            { pattern: /^papers$/i, exactName: 'Papers', category: 'Education' },

            // Electronics & Appliances
            { pattern: /eelctic.*fan|electic.*fan|electric.*fan/i, exactName: 'Electric Fan', category: 'Electronics' },
            { pattern: /^fan$|ceiling.*fan|table.*fan|exhaust.*fan/i, exactName: 'Fan', category: 'Electronics' },
            { pattern: /^tv$|television|smart.*tv|led.*tv/i, exactName: 'TV', category: 'Electronics' },
            { pattern: /battery/i, exactName: 'Battery', category: 'Electronics' },
            { pattern: /^cell$/i, exactName: 'Cell', category: 'Electronics' },
            { pattern: /electric.*switch|switch/i, exactName: 'Electric Switch', category: 'Electronics' },

            // Medical & Health
            { pattern: /icu.*care/i, exactName: 'ICU Care', category: 'Medical' },
            { pattern: /ultrasound/i, exactName: 'Ultrasound', category: 'Medical' },
            { pattern: /pathology.*test/i, exactName: 'Pathology Test', category: 'Medical' },
            { pattern: /medical.*test/i, exactName: 'Medical Test', category: 'Medical' },
            { pattern: /medical.*powder/i, exactName: 'Medical Powder', category: 'Medical' },
            { pattern: /doctor.*fees/i, exactName: 'Doctor Fees', category: 'Medical' },
            { pattern: /medical.*vaccination|vaccination/i, exactName: 'Medical + Vaccination', category: 'Medical' },
            { pattern: /medicine.*vd3/i, exactName: 'Medicine VD3', category: 'Medical' },
            { pattern: /medicines/i, exactName: 'Medicines', category: 'Medical' },
            { pattern: /medicine/i, exactName: 'Medicine', category: 'Medical' },
            { pattern: /cotton.*band/i, exactName: 'Cotton & Bandage', category: 'Medical' },
            { pattern: /medical.*1000.*apr.*7/i, exactName: 'Medical ₹1000, Apr 7', category: 'Medical' },
            { pattern: /medical.*1000.*apr.*6/i, exactName: 'Medical ₹1000, Apr 6', category: 'Medical' },

            // Personal Care
            { pattern: /ahir.*cut|hair.*cut|haircut/i, exactName: 'Hair Cut', category: 'Personal Care' },
            { pattern: /hair.*color/i, exactName: 'Hair Color', category: 'Personal Care' },
            { pattern: /sanitary.*pad/i, exactName: 'Sanitary Pads', category: 'Personal Care' },
            { pattern: /toothpaste/i, exactName: 'Toothpaste', category: 'Personal Care' },
            { pattern: /soap/i, exactName: 'Soap', category: 'Personal Care' },
            { pattern: /surf.*excel/i, exactName: 'Surf Excel', category: 'Personal Care' },
            { pattern: /surf/i, exactName: 'Surf', category: 'Personal Care' },
            { pattern: /^radhika$/i, exactName: 'Radhika', category: 'Personal Care' },

            // Food & Grocery
            { pattern: /fruit/i, exactName: 'Fruit', category: 'Food' },
            { pattern: /vegetables|vegetable/i, exactName: 'Vegetables', category: 'Food' },
            { pattern: /curd/i, exactName: 'Curd', category: 'Food' },
            { pattern: /food/i, exactName: 'Food', category: 'Food' },
            { pattern: /bread/i, exactName: 'Bread', category: 'Food' },
            { pattern: /ice.*cream/i, exactName: 'Ice Cream', category: 'Food' },
            { pattern: /sweets|sweet/i, exactName: 'Sweets', category: 'Food' },
            { pattern: /snacks|snack/i, exactName: 'Snacks', category: 'Food' },
            { pattern: /cake/i, exactName: 'Cake', category: 'Food' },
            { pattern: /paneer/i, exactName: 'Paneer', category: 'Food' },
            { pattern: /dairy/i, exactName: 'Dairy', category: 'Food' },
            { pattern: /milk/i, exactName: 'Milk', category: 'Food' },
            { pattern: /coldrink|cold.*drink/i, exactName: 'Coldrink', category: 'Food' },
            { pattern: /juice/i, exactName: 'Juice', category: 'Food' },
            { pattern: /coffee/i, exactName: 'Coffee', category: 'Food' },
            { pattern: /grocery/i, exactName: 'Grocery', category: 'Food' },
            { pattern: /^oil$/i, exactName: 'Oil', category: 'Food' },

            // Fuel & Service
            { pattern: /scooty.*petrol/i, exactName: 'Scooty Petrol', category: 'Fuel' },
            { pattern: /scooty.*service/i, exactName: 'Scooty Service', category: 'Service' },
            { pattern: /car.*petrol/i, exactName: 'Car Petrol', category: 'Fuel' },
            { pattern: /car.*service/i, exactName: 'Car Service', category: 'Service' },
            { pattern: /bike.*petrol/i, exactName: 'Bike Petrol', category: 'Fuel' },
            { pattern: /bike.*service/i, exactName: 'Bike Service', category: 'Service' },
            { pattern: /scooter.*service/i, exactName: 'Scooter Service', category: 'Service' },
            { pattern: /scooter.*petrol/i, exactName: 'Scooter Petrol', category: 'Fuel' },
            { pattern: /^auto$/i, exactName: 'Auto', category: 'Transport' },
            { pattern: /^petrol$/i, exactName: 'Petrol', category: 'Fuel' },
            { pattern: /^fuel$/i, exactName: 'Fuel', category: 'Fuel' },
            { pattern: /^engine$/i, exactName: 'Engine', category: 'Transport' },
            { pattern: /^service$/i, exactName: 'Service', category: 'Service' },
            { pattern: /^train$/i, exactName: 'Train', category: 'Transport' },
            { pattern: /^metro$/i, exactName: 'Metro', category: 'Transport' },

            // Bills & Utilities
            { pattern: /jio.*fiber|fiber/i, exactName: 'Jio Fiber', category: 'Bills' },
            { pattern: /recharge/i, exactName: 'Recharge', category: 'Bills' },
            { pattern: /13000.*rent|10000.*rent/i, exactName: '13000 Rent+Security', category: 'Bills' },
            { pattern: /room.*rent/i, exactName: 'Room Rent', category: 'Bills' },
            { pattern: /axix|axis/i, exactName: 'Axis', category: 'Bills' },
            { pattern: /sbi/i, exactName: 'SBI', category: 'Bills' },
            { pattern: /office.*365/i, exactName: 'Office 365', category: 'Bills' },
            { pattern: /bulb.*jan/i, exactName: 'Bulb Jan 4, 2026 - Jan 4, 2028', category: 'Bills' },
            { pattern: /bulb.*jun/i, exactName: 'Bulb Jun 15, 26 - June 15, 27', category: 'Bills' },
            { pattern: /feb.*2026.*mar/i, exactName: 'Feb 2026 - Mar 2026', category: 'Bills' },
            { pattern: /advance.*payment/i, exactName: 'Advance Payment', category: 'Bills' },
            { pattern: /locker/i, exactName: 'Locker', category: 'Bills' },

            // Shopping
            { pattern: /shoes.*slippers/i, exactName: 'Shoes & Slippers', category: 'Shopping' },
            { pattern: /shoes/i, exactName: 'Shoes', category: 'Shopping' },
            { pattern: /jewellery/i, exactName: 'Jewellery', category: 'Shopping' },
            { pattern: /nagrela/i, exactName: 'Nagrela', category: 'Shopping' },
            { pattern: /cover/i, exactName: 'Cover', category: 'Shopping' },
            { pattern: /belt/i, exactName: 'Belt', category: 'Shopping' },
            { pattern: /amazon.*watch/i, exactName: 'Amazon Watches', category: 'Shopping' },
            { pattern: /amazon/i, exactName: 'Amazon', category: 'Shopping' },
            { pattern: /vishal.*mart/i, exactName: 'Vishal Mart', category: 'Shopping' },
            { pattern: /redmi.*watch|watch.*strap/i, exactName: 'Redmi Watch Strap', category: 'Shopping' },
            { pattern: /shopping.*radhika/i, exactName: 'Shopping Radhika', category: 'Shopping' },
            { pattern: /shopping/i, exactName: 'Shopping', category: 'Shopping' },
            { pattern: /money.*distribution.*saari/i, exactName: 'Money Distribution & Saari', category: 'Shopping' },

            // Entertainment
            { pattern: /birthday.*gift/i, exactName: 'Birthday Gift', category: 'Entertainment' },
            { pattern: /birthday/i, exactName: 'Birthday', category: 'Entertainment' },
            { pattern: /candle.*ribbon/i, exactName: 'Candle & Ribbon', category: 'Entertainment' },
            { pattern: /reception/i, exactName: 'Reception', category: 'Entertainment' },
            { pattern: /movie/i, exactName: 'Movie', category: 'Entertainment' },
            { pattern: /fair/i, exactName: 'Fair', category: 'Entertainment' },

            // Household Utilities
            { pattern: /home/i, exactName: 'Home', category: 'Household Utilities' },
            { pattern: /shoes.*polish/i, exactName: 'Shoes Polish', category: 'Household Utilities' },
            { pattern: /tap.*jun/i, exactName: 'Tap Jun 15, 2026', category: 'Household Utilities' },
            { pattern: /lighter/i, exactName: 'Lighter', category: 'Household Utilities' },
            { pattern: /cups.*plates/i, exactName: 'Cups & Plates', category: 'Household Utilities' },
            { pattern: /mosquito.*repellent/i, exactName: 'Mosquito Repellent', category: 'Household Utilities' },
            { pattern: /folding.*bed/i, exactName: 'Folding Bed', category: 'Household Utilities' },
            { pattern: /labour.*charges|labour/i, exactName: 'Labour Charges', category: 'Household Utilities' },

            // Other / AI
            { pattern: /gemini.*pro/i, exactName: 'Gemini Pro', category: 'Other' },
            { pattern: /^ai$/i, exactName: 'AI', category: 'Other' },
            { pattern: /money.*1500/i, exactName: 'Money ₹1500', category: 'Other' },
            { pattern: /money.*distribution/i, exactName: 'Money Distribution', category: 'Other' },
            { pattern: /anil.*chahar/i, exactName: 'Anil Chahar', category: 'Other' },
            { pattern: /radhika.*chahar/i, exactName: 'Radhika Chahar', category: 'Other' }
        ];

        data.forEach(row => {
            let itemName = (row[1] || '').toString().trim();
            if (!itemName) return;

            const cleanName = stripEmojiIcon(itemName);
            let rowChanged = false;

            if (cleanName && cleanName !== itemName) {
                nameReplacements[itemName] = cleanName;
                row[1] = cleanName;
                itemName = cleanName;
                rowChanged = true;
            }

            let ruleMatched = false;

            // 1. Check specific known items to ensure proper category in Col C
            for (const rule of specificRules) {
                if (rule.pattern.test(itemName) || (cleanName && rule.pattern.test(cleanName))) {
                    ruleMatched = true;
                    if (!row[2] || forceOverride) {
                        row[2] = rule.category;
                        rowChanged = true;
                    }
                    break;
                }
            }

            // 2. Fallback category inference if rule did not match and category is missing/general
            if (!ruleMatched && (!row[2] || row[2] === 'General' || row[2] === 'Uncategorized' || forceOverride)) {
                const inferredCat = inferCategoryForItem(row[1]);
                if (inferredCat && inferredCat !== 'General' && row[2] !== inferredCat) {
                    row[2] = inferredCat;
                    rowChanged = true;
                }
            }

            if (rowChanged) {
                sheetUpdated = true;
                updatedCount++;
            }
        });

        // 4. Ensure mandatory user items exist
        const mandatoryItems = [
            { exactName: 'Durga Pooja', category: 'Festivals' },
            { exactName: 'Diwali', category: 'Festivals' },
            { pattern: /holi/i, exactName: 'Holi', category: 'Festivals' },
            { exactName: 'Karvachauth', category: 'Festivals' },
            { exactName: 'School Stationary', category: 'Education' },
            { pattern: /^Fan$/i, exactName: 'Fan', category: 'Electronics' },
            { pattern: /Electric\s*Fan/i, exactName: 'Electric Fan', category: 'Electronics' },
            { pattern: /\btv\b|television/i, exactName: 'TV', category: 'Electronics' },
            { pattern: /Hair\s*Cut/i, exactName: 'Hair Cut', category: 'Personal Care' },
            { pattern: /Hair\s*Color/i, exactName: 'Hair Color', category: 'Personal Care' }
        ];

        let nextId = data.length > 0 ? (Math.max(...data.map(r => parseInt(r[0]) || 0)) + 1) : 1;
        const existingNames = new Set(data.map(r => (r[1] || '').toString().trim().toLowerCase()));

        const itemsToAppend = [];
        mandatoryItems.forEach(item => {
            const lowerName = item.exactName.toLowerCase();
            const exists = Array.from(existingNames).some(name => {
                if (item.pattern) return item.pattern.test(name);
                return name === lowerName || name.includes(item.exactName.toLowerCase().replace(/^[\p{Extended_Pictographic}\p{Emoji_Presentation}☀-➿\s]+/u, '').trim());
            });

            if (!exists) {
                itemsToAppend.push([
                    nextId++,
                    item.exactName,
                    item.category,
                    new Date(),
                    'Web App'
                ]);
            }
        });

        if (sheetUpdated) {
            range.setValues(data);
            Logger.log('List sheet items and categories updated: ' + updatedCount + ' rows changed.');

            // Update occurrences in month sheets
            if (Object.keys(nameReplacements).length > 0) {
                MONTHS.forEach(month => {
                    try {
                        const monthSheet = ss.getSheetByName(month);
                        if (monthSheet && typeof monthSheet.getLastRow === 'function' && monthSheet.getLastRow() > 1) {
                            const itemRange = monthSheet.getRange(2, 5, monthSheet.getLastRow() - 1, 1);
                            const itemVals = itemRange.getValues();
                            let mChanged = false;
                            itemVals.forEach(r => {
                                const val = (r[0] || '').toString().trim();
                                if (nameReplacements[val]) {
                                    r[0] = nameReplacements[val];
                                    mChanged = true;
                                }
                            });
                            if (mChanged) {
                                itemRange.setValues(itemVals);
                            }
                        }
                    } catch (mErr) {
                        Logger.log('Month sheet update error for ' + month + ': ' + mErr.message);
                    }
                });
            }

        }

        if (itemsToAppend.length > 0) {
            itemsToAppend.forEach(row => {
                listSheet.appendRow(row);
            });
            Logger.log('Appended ' + itemsToAppend.length + ' mandatory missing items.');
        }

        return {
            updatedCount: updatedCount + itemsToAppend.length,
            totalRows: lastRow - 1 + itemsToAppend.length
        };
    } catch (err) {
        Logger.log('Error in autoEnrichMissingCategoriesAndIcons: ' + err.message);
        return { updatedCount: 0, totalRows: 0, error: err.message };
    }
}

/**
 * Force-syncs and fixes all item categories and missing icons in the 'List' sheet.
 * Can be triggered via web app query (?page=syncList) or admin call.
 */
/**
 * Cleans all icons/emojis from Column B of the 'List' sheet,
 * deduplicates the items, renumbers them sequentially,
 * and updates data validation across month sheets.
 */
function cleanAllColumnEIconsAndStopTriggers() {
    try {
        const ss = SpreadsheetApp.openById(MAIN_ID);
        const results = {};
        let totalCleanedColE = 0;
        let totalCleanedColB = 0;

        // 1. Inspect and remove any triggers on the project to prevent automatic recreation
        var removedTriggers = [];
        try {
            var triggers = ScriptApp.getProjectTriggers();
            triggers.forEach(function (t) {
                removedTriggers.push({
                    id: t.getUniqueId(),
                    handler: t.getHandlerFunction(),
                    type: t.getEventType().toString()
                });
                try {
                    ScriptApp.deleteTrigger(t);
                } catch (te) {
                    Logger.log('Error deleting trigger: ' + te.message);
                }
            });
        } catch (trigErr) {
            Logger.log('Trigger inspection notice: ' + trigErr.message);
        }

        // 2. Process all sheets in the spreadsheet (Months, Data, etc.)
        var sheets = ss.getSheets();
        sheets.forEach(function (sheet) {
            try {
                if (typeof sheet.getType === 'function' && sheet.getType() !== SpreadsheetApp.SheetType.GRID) {
                    return;
                }
                var sheetName = sheet.getName();
                // Skip audit/login sheet
                if (sheetName === 'Login' || sheetName === 'Audit__Log') return;

                var lastRow = sheet.getLastRow();
                var lastCol = sheet.getLastColumn();
                if (lastRow <= 1) return;

                var colEChanged = 0;
                var colBChanged = 0;

                // Handle 'List' sheet separately
                if (sheetName === 'List') {
                    // Remove any unwanted rows like 'Rudra Baby 6 Months'
                    for (var rIdx = lastRow; rIdx >= 2; rIdx--) {
                        var rowVal = (sheet.getRange(rIdx, 2).getValue() || '').toString().trim();
                        if (/rudra\s*baby\s*6\s*months/i.test(rowVal)) {
                            sheet.deleteRow(rIdx);
                        }
                    }
                    lastRow = sheet.getLastRow();
                    if (lastRow > 1 && lastCol >= 2) {
                        var lRange = sheet.getRange(2, 2, lastRow - 1, 1);
                        var lVals = lRange.getValues();
                        for (var i = 0; i < lVals.length; i++) {
                            var val = (lVals[i][0] || '').toString().trim();
                            if (!val) continue;
                            var clean = stripEmojiIcon(val);
                            if (clean && clean !== val) {
                                lVals[i][0] = clean;
                                colEChanged++;
                            }
                        }
                        if (colEChanged > 0) {
                            lRange.setValues(lVals);
                        }
                    }
                    results['List'] = { totalRows: lastRow - 1, cleanedItems: colEChanged };
                    return;
                }

                // For Month sheets, Data sheet, and other expense sheets:
                // Clean Column E (Item List) if sheet has at least 5 columns
                if (lastCol >= 5) {
                    var eRange = sheet.getRange(2, 5, lastRow - 1, 1);
                    var eVals = eRange.getValues();
                    for (var j = 0; j < eVals.length; j++) {
                        var valE = (eVals[j][0] || '').toString().trim();
                        if (!valE) continue;
                        var cleanE = stripEmojiIcon(valE);
                        if (cleanE !== valE) {
                            eVals[j][0] = cleanE;
                            colEChanged++;
                        }
                    }
                    if (colEChanged > 0) {
                        eRange.setValues(eVals);
                        totalCleanedColE += colEChanged;
                    }
                    // Clear any data validation dropdowns on Column E
                    try {
                        eRange.clearDataValidations();
                    } catch (cErr) { }
                }

                // Clean Column B (Unique ID) if sheet has at least 2 columns
                if (lastCol >= 2) {
                    var bRange = sheet.getRange(2, 2, lastRow - 1, 1);
                    var bVals = bRange.getValues();
                    for (var k = 0; k < bVals.length; k++) {
                        var valB = (bVals[k][0] || '').toString().trim();
                        if (!valB) continue;
                        var cleanB = stripEmojiFromUniqueId(valB);
                        if (cleanB !== valB) {
                            bVals[k][0] = cleanB;
                            colBChanged++;
                        }
                    }
                    if (colBChanged > 0) {
                        bRange.setValues(bVals);
                        totalCleanedColB += colBChanged;
                    }
                }

                results[sheetName] = {
                    totalRows: lastRow - 1,
                    cleanedColE: colEChanged,
                    cleanedColB: colBChanged
                };
            } catch (sheetErr) {
                Logger.log('Skipping sheet: ' + sheetErr.message);
            }
        });

        Logger.log('Clean complete: ' + totalCleanedColE + ' Column E items cleaned, ' + totalCleanedColB + ' Column B IDs cleaned.');

        return {
            success: true,
            totalCleanedColE: totalCleanedColE,
            totalCleanedColB: totalCleanedColB,
            removedTriggers: removedTriggers,
            sheetDetails: results,
            timestamp: new Date().toISOString()
        };
    } catch (err) {
        Logger.log('Error in cleanAllColumnEIconsAndStopTriggers: ' + err.message);
        return { success: false, error: err.message, stack: err.stack };
    }
}

function removeIconsFromListSheet() {
    return cleanAllColumnEIconsAndStopTriggers();
}

function syncAndFixListSheetNow() {
    return cleanAllColumnEIconsAndStopTriggers();
}

/**
 * Deduplicates items in the List sheet, cleans spaces, and renumbers IDs sequentially.
 */
function deduplicateAndRenumberListSheet(ss, listSheet) {
    try {
        const lastRow = listSheet.getLastRow();
        if (lastRow <= 1) return;
        const values = listSheet.getRange(2, 1, lastRow - 1, 5).getValues();
        const seen = new Set();
        const cleanRows = [];
        let idCounter = 1;

        values.forEach(r => {
            const rawItem = (r[1] || '').toString().trim();
            const itemName = stripEmojiIcon(rawItem);
            const category = (r[2] || '').toString().trim() || inferCategoryForItem(itemName);
            if (!itemName) return;
            const normKey = itemName.toLowerCase();
            if (!seen.has(normKey)) {
                seen.add(normKey);
                cleanRows.push([
                    idCounter++,
                    itemName,
                    category,
                    r[3] || new Date(),
                    r[4] || 'Web App'
                ]);
            }
        });

        listSheet.getRange(2, 1, lastRow - 1, 5).clearContent();
        if (cleanRows.length > 0) {
            listSheet.getRange(2, 1, cleanRows.length, 5).setValues(cleanRows);
        }
    } catch (err) {
        Logger.log('Error in deduplicateAndRenumberListSheet: ' + err.message);
    }
}


function getYearlyData(year, requestingUser) {
    try {
        let yearlyData = {};
        let yearlyTotal = 0;

        // Initialize all months to 0
        MONTHS.forEach(month => yearlyData[month] = 0);

        const allDataResult = getAllData(requestingUser);
        if (allDataResult.error) return { error: allDataResult.error };

        (allDataResult.allExpenses || []).forEach(expense => {
            if (expense[5] !== String(year)) return;
            const month = expense[1];
            if (!MONTHS.includes(month)) return;
            const amount = parseFloat(expense[3]) || 0;
            yearlyData[month] += amount;
            yearlyTotal += amount;
        });

        yearlyData["Total"] = yearlyTotal;
        yearlyData["Year"] = year;
        return yearlyData;

    } catch (e) {
        console.error("Error in getYearlyData:", e.message);
        return { error: e.message };
    }
}

/**
* Gets comprehensive yearly report with all calculations
* @param {string} year - The year to generate report for
* @returns {Object} Complete report data
*/
function getYearlyReport(year, requestingUser) {
    try {
        // Get all data
        const allDataResult = getAllData(requestingUser);

        if (allDataResult.error) {
            return { error: allDataResult.error };
        }

        const allExpenses = allDataResult.allExpenses || [];

        if (allExpenses.length === 0) {
            return {
                year: year,
                yearlyTotal: 0,
                monthlyTotals: [],
                categorySummary: [],
                totalTransactions: 0,
                uniqueCategories: 0,
                detailedData: []
            };
        }

        let yearlyTotal = 0;
        let monthlyTotals = {};
        let categorySummary = {};
        let detailedData = [];
        let allCategories = new Set();

        // Initialize monthly totals
        MONTHS.forEach(month => {
            monthlyTotals[month] = 0;
        });

        // Filter expenses for the target year
        const yearlyExpenses = allExpenses.filter(expense => {
            const expenseYear = expense[5]; // YEAR column
            return expenseYear === year;
        });

        // Process yearly expenses
        yearlyExpenses.forEach(expense => {
            const amount = parseFloat(expense[3]) || 0;
            const month = expense[1]; // MONTH column
            const category = expense[2]; // ITEM LIST column

            yearlyTotal += amount;

            if (month && MONTHS.includes(month)) {
                monthlyTotals[month] += amount;
            }

            if (category) {
                if (!categorySummary[category]) {
                    categorySummary[category] = 0;
                }
                categorySummary[category] += amount;
                allCategories.add(category);
            }

            detailedData.push([
                expense[0], // DATE
                month,
                category,
                amount.toFixed(2),
                expense[4], // CREDIT
                year,
                expense[6] // ADMIN
            ]);
        });

        // Convert monthly totals to array
        const monthlyTotalsArray = MONTHS.map(month => ({
            month: month,
            total: monthlyTotals[month] || 0
        }));

        // Convert category summary to array and sort
        const categorySummaryArray = Object.entries(categorySummary)
            .map(([category, total]) => ({
                category: category,
                total: parseFloat(total.toFixed(2))
            }))
            .sort((a, b) => b.total - a.total);

        // Calculate category percentages
        const categoryPercentages = categorySummaryArray.map(item => ({
            category: item.category,
            amount: item.total,
            percentage: yearlyTotal > 0 ? ((item.total / yearlyTotal) * 100).toFixed(1) + "%" : "0%"
        }));

        // Find highest spending month
        let highestMonth = { month: "", total: 0 };
        monthlyTotalsArray.forEach(m => {
            if (m.total > highestMonth.total) {
                highestMonth = m;
            }
        });

        // Calculate average monthly expense
        const monthsWithData = monthlyTotalsArray.filter(m => m.total > 0).length;
        const averageMonthlyExpense = monthsWithData > 0
            ? (yearlyTotal / monthsWithData).toFixed(2)
            : 0;

        // Sort detailed data by date (newest first)
        detailedData.sort((a, b) => {
            try {
                const dateA = parseDateString(a[0], parseInt(a[5]));
                const dateB = parseDateString(b[0], parseInt(b[5]));
                return dateB - dateA;
            } catch (e) {
                return 0;
            }
        });

        return {
            year: year,
            yearlyTotal: parseFloat(yearlyTotal.toFixed(2)),
            monthlyTotals: monthlyTotalsArray,
            categorySummary: categorySummaryArray,
            categoryPercentages: categoryPercentages,
            topCategories: categorySummaryArray.slice(0, 5),
            averageMonthlyExpense: parseFloat(averageMonthlyExpense),
            highestMonth: highestMonth,
            totalTransactions: detailedData.length,
            uniqueCategories: allCategories.size,
            detailedData: detailedData
        };
    } catch (e) {
        console.error("Error in getYearlyReport:", e.message);
        return { error: e.message };
    }
}

/**
 * Gets available years from the canonical month tabs.
 * @returns {Array<string>} Array of available years.
 */
function getAvailableYears() {
    try {
        const allDataResult = getAllData();
        if (allDataResult.error) throw new Error(allDataResult.error);
        const yearsSet = new Set();

        (allDataResult.allExpenses || []).forEach(expense => {
            if (expense[5]) yearsSet.add(String(expense[5]));
        });

        // Add current year if no data found
        if (yearsSet.size === 0) {
            yearsSet.add(new Date().getFullYear().toString());
        }

        // Convert to array and sort in descending order
        const years = Array.from(yearsSet).sort((a, b) => parseInt(b) - parseInt(a));
        return years;
    } catch (e) {
        console.error("Error in getAvailableYears:", e.message);
        return [new Date().getFullYear().toString()];
    }
}

// Simplified versions of other report functions
function getYearlyCategorySummary(year) {
    return getYearlyReport(year);
}

function getMonthlyTrends(year) {
    const report = getYearlyReport(year);
    if (report.error) return report;

    const monthlyTrends = report.monthlyTotals.map((monthData, index) => ({
        month: monthData.month,
        total: monthData.total,
        categories: 0,
        growth: index === 0 ? 0 :
            report.monthlyTotals[index - 1].total > 0 ?
                ((monthData.total - report.monthlyTotals[index - 1].total) / report.monthlyTotals[index - 1].total * 100).toFixed(1) : 0
    }));

    return {
        year: year,
        monthlyTrends: monthlyTrends,
        peakMonth: report.highestMonth
    };
}

function getCategoryAnalysis(year) {
    const report = getYearlyReport(year);
    if (report.error) return report;

    const total = report.yearlyTotal;
    const categoryAnalysis = report.categorySummary.map(cat => ({
        category: cat.category,
        amount: cat.total,
        percentage: total > 0 ? (cat.total / total * 100).toFixed(1) : 0,
        monthlyAverage: (cat.total / 12).toFixed(2)
    }));

    return {
        year: year,
        categoryAnalysis: categoryAnalysis,
        topCategory: categoryAnalysis[0] || null
    };
}

function getCreditDistribution(year) {
    const report = getYearlyReport(year);
    if (report.error) return report;

    const creditSummary = {};
    let totalAmount = 0;

    report.detailedData.forEach(expense => {
        const creditType = expense[4] ? expense[4].toString().trim() : "Not Specified";
        const amount = parseFloat(expense[3]) || 0;

        if (!creditSummary[creditType]) {
            creditSummary[creditType] = 0;
        }
        creditSummary[creditType] += amount;
        totalAmount += amount;
    });

    const creditDistribution = Object.entries(creditSummary).map(([creditType, amount]) => ({
        creditType: creditType,
        amount: parseFloat(amount.toFixed(2)),
        percentage: totalAmount > 0 ? ((amount / totalAmount) * 100).toFixed(1) + "%" : "0%"
    })).sort((a, b) => b.amount - a.amount);

    return {
        year: year,
        creditDistribution: creditDistribution,
        mostUsedCredit: creditDistribution[0] || null
    };
}

/**
* Gets yearly detailed data for a specific year
* @param {string} year - The year to get detailed data for
* @returns {Object} Detailed yearly data
*/
function getYearlyDetailedData(year) {
    try {
        const allDataResult = getAllData();

        if (allDataResult.error) {
            return { error: allDataResult.error };
        }

        const allExpenses = allDataResult.allExpenses || [];
        const yearlyExpenses = allExpenses.filter(expense => {
            const expenseYear = expense[5]; // YEAR column
            return expenseYear === year;
        });

        const uniqueCategories = [...new Set(yearlyExpenses.map(expense => expense[2]))].sort();
        const totalAmount = yearlyExpenses.reduce((sum, expense) => sum + parseFloat(expense[3]), 0);

        return {
            allExpenses: yearlyExpenses.map(expense => [
                expense[0], // DATE
                expense[1], // MONTH
                expense[2], // ITEM LIST
                parseFloat(expense[3]), // AMOUNT
                expense[4], // CREDIT
                expense[5]  // YEAR
            ]),
            uniqueCategories: uniqueCategories,
            totalAmount: parseFloat(totalAmount.toFixed(2)),
            year: year
        };
    } catch (e) {
        console.error("Error in getYearlyDetailedData:", e.message);
        return { error: e.message };
    }
}

/*=====================================
Add New Item to List Sheet Functionality
=====================================*/

/**
* Adds a new item to the "List" sheet in column B
* @param {string} itemName - The new item to add
* @param {string} category - Optional category for the item
* @returns {Object} Success or error response
*/
function addItemToList(itemName, category) {
    try {
        if (!itemName || itemName.trim() === '') {
            return {
                success: false,
                message: 'Item Name Cannot Be Empty'
            };
        }

        const ss = SpreadsheetApp.openById(MAIN_ID);
        const listSheet = ensureListSheet();

        // Check if item already exists (case-insensitive)
        const existingItems = getItemList();
        const itemExists = existingItems.some(item =>
            item.toLowerCase() === itemName.trim().toLowerCase()
        );

        if (itemExists) {
            return {
                success: false,
                message: `"${itemName}" Already Exists In List`
            };
        }

        // Get the next ID (since row 1 is header, lastRow equals next sequential ID)
        const lastRow = listSheet.getLastRow();
        const nextId = Math.max(1, lastRow);

        // Format date
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const formattedDate = `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

        let finalItemName = stripEmojiIcon(itemName.trim());
        let finalCategory = (category && category.trim()) ? stripEmojiIcon(category.trim()) : inferCategoryForItem(finalItemName);

        // Add the new item to List sheet: Col A: ID, Col B: Item, Col C: Category, Col D: Date, Col E: Added By
        listSheet.appendRow([
            nextId,
            finalItemName,
            finalCategory,
            formattedDate,
            "Web App"
        ]);

        return {
            success: true,
            message: `"${finalItemName}" added successfully to List sheet!`,
            newItem: finalItemName,
            category: finalCategory
        };

    } catch (error) {
        Logger.log('Error Adding New Item: ' + error.message);
        return {
            success: false,
            message: 'Error Adding Item: ' + error.toString()
        };
    }
}

/**
 * Removes data validation dropdowns from the full data portion of Column E
 * across all month sheets (Jan to Dec) and the Data sheet so that only text remains without dropdowns.
 */
function removeDropdownsFromColumnE() {
    try {
        const ss = SpreadsheetApp.openById(MAIN_ID);
        const results = {};

        MONTHS.forEach(month => {
            try {
                const sheet = ss.getSheetByName(month);
                if (sheet) {
                    const rowCount = sheet.getMaxRows() - 1;
                    if (rowCount > 0) {
                        const itemListRange = sheet.getRange(2, 5, rowCount, 1);
                        itemListRange.clearDataValidations();
                        results[month] = { rows: rowCount, dropdownsRemoved: true };
                    }
                }
            } catch (mErr) {
                Logger.log('Error clearing dropdowns for ' + month + ': ' + mErr.message);
                results[month] = { error: mErr.message };
            }
        });

        // Also Data sheet
        try {
            const dataSheet = ss.getSheetByName("Data");
            if (dataSheet) {
                const rowCount = dataSheet.getMaxRows() - 1;
                if (rowCount > 0) {
                    const dataRange = dataSheet.getRange(2, 5, rowCount, 1);
                    dataRange.clearDataValidations();
                    results["Data"] = { rows: rowCount, dropdownsRemoved: true };
                }
            }
        } catch (dErr) {
            Logger.log('Error clearing dropdowns for Data sheet: ' + dErr.message);
            results["Data"] = { error: dErr.message };
        }

        Logger.log('Dropdowns removed from Column E in all month sheets and Data sheet');
        return { success: true, results: results };
    } catch (error) {
        Logger.log('Error Removing Data Validations: ' + error.message);
        return { success: false, error: error.message };
    }
}

/**
 * Removes leading emoji/icons from the Item List column on each month sheet and Data.
 */
function removeIconsFromColumnE() {
    try {
        const ss = SpreadsheetApp.openById(MAIN_ID);
        const results = {};
        const sheetNames = MONTHS.concat(['Data']);

        sheetNames.forEach(sheetName => {
            const sheet = ss.getSheetByName(sheetName);
            if (!sheet) return;

            if (String(sheet.getRange(1, 5).getDisplayValue()).trim() !== 'Item List') {
                results[sheetName] = { skipped: true, reason: 'Column E header is not Item List' };
                return;
            }

            const lastRow = sheet.getLastRow();
            if (lastRow <= 1) {
                results[sheetName] = { rowsChecked: 0, iconsRemoved: 0 };
                return;
            }

            const itemListRange = sheet.getRange(2, 5, lastRow - 1, 1);
            const values = itemListRange.getValues();
            let iconsRemoved = 0;

            values.forEach(row => {
                const original = row[0];
                if (original === '' || original === null) return;
                const cleaned = stripEmojiIcon(original);
                if (cleaned !== String(original).trim()) {
                    row[0] = cleaned;
                    iconsRemoved++;
                }
            });

            if (iconsRemoved > 0) itemListRange.setValues(values);
            results[sheetName] = { rowsChecked: values.length, iconsRemoved };
        });

        SpreadsheetApp.flush();
        return { success: true, results };
    } catch (error) {
        Logger.log('Error Removing Icons From Column E: ' + error.message);
        return { success: false, error: error.message };
    }
}

/**
>>>>>>> c13e5a1 (Auto update: 2026-10-16 19:29)
 * Dropdowns removed per user requirement: clear validations to ensure Column E remains plain text only
 */
function updateDataValidationForItemList() {
    return removeDropdownsFromColumnE();
}

/**
* Export functions for CSV download
*/

/**
* Exports data for a specific month to CSV format
* @param {string} monthName - The month to export
* @returns {Object} CSV content and filename
*/
function exportSingleSheetToExcel(sheetName) {
    try {
        const ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(MAIN_ID);
        const sheet = ss.getSheetByName(sheetName);
        if (!sheet) {
            return { error: `Sheet "${sheetName}" not found.` };
        }

        // Create a temporary spreadsheet
        const tempName = `Expenses_${sheetName}_${new Date().getFullYear()}`;
        const tempSS = SpreadsheetApp.create(tempName);
        const tempId = tempSS.getId();

        // Copy the target sheet to the temporary spreadsheet
        const copiedSheet = sheet.copyTo(tempSS);
        copiedSheet.setName(sheetName);

        // Remove the default "Sheet1" sheet
        const defaultSheet = tempSS.getSheetByName("Sheet1");
        if (defaultSheet) {
            tempSS.deleteSheet(defaultSheet);
        }

        // Flush changes
        SpreadsheetApp.flush();

        // Fetch the XLSX bytes of the temporary spreadsheet
        const url = `https://docs.google.com/spreadsheets/d/${tempId}/export?format=xlsx`;
        const token = ScriptApp.getOAuthToken();
        const response = UrlFetchApp.fetch(url, {
            headers: {
                'Authorization': 'Bearer ' + token
            },
            muteHttpExceptions: true
        });

        if (response.getResponseCode() !== 200) {
            // Clean up before throwing error
            DriveApp.getFileById(tempId).setTrashed(true);
            return { error: `Failed to export sheet. Status: ${response.getResponseCode()}` };
        }

        const blob = response.getBlob();
        const base64Data = Utilities.base64Encode(blob.getBytes());

        // Delete the temporary spreadsheet from Drive
        DriveApp.getFileById(tempId).setTrashed(true);

        return {
            success: true,
            isExcelBase64: true,
            base64Data: base64Data,
            fileName: `${tempName}.xlsx`
        };
    } catch (e) {
        return { error: e.message };
    }
}

function exportData(monthName) {
    return exportSingleSheetToExcel(monthName);
}

function exportAllData() {
    try {
        const ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(MAIN_ID);
        const spreadsheetId = ss.getId();
        return {
            success: true,
            isExcel: true,
            url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=xlsx`,
            fileName: `All_Expenses_${new Date().getFullYear()}.xlsx`
        };
    } catch (e) {
        return { error: e.message };
    }
}

/**
* Enhanced addEntry function to handle new items
* @param {Object} entryData - The expense data
* @returns {Object} Response with success/error
*/
function addExpenseEntry(entryData) {
    try {
        // Check if we need to add a new item to the list
        if (entryData.isNewItem && entryData.newItemName) {
            const addItemResult = addItemToList(entryData.newItemName, entryData.category);
            if (!addItemResult.success) {
                return addItemResult; // Return error if item addition failed
            }
            // Use the new item name for the expense
            entryData.itemList = addItemResult.newItem;
        }

        // Proceed with adding the expense entry
        return addEntry({
            date: entryData.date,
            itemList: entryData.itemList,
            amount: entryData.amount,
            credit: entryData.credit,
            user: entryData.user
        });

    } catch (error) {
        return {
            success: false,
            message: 'Error Processing Expense: ' + error.toString()
        };
    }
}


// =======================================
// NEW DATA SUMMARY & GRAPHS FUNCTIONS
// =======================================

/**
* Fetches summary data from the 'Data' sheet in MAIN_ID.
* @returns {Object} Summary metrics and data for dashboards.
*/
function getSummaryData(year, requestingUser) {
    try {
        const allDataResult = getAllData(requestingUser);
        if (allDataResult.error) return { error: allDataResult.error };
        const expenses = allDataResult.allExpenses || [];
        if (expenses.length === 0) return getEmptySummary();

        // Support 'all' or empty for All Years
        const isAllYears = (!year || year === 'all');
        const targetYear = isAllYears ? '' : year.toString();

        let totalAmount = 0;
        const monthlyTotals = {};
        const categoryTotals = {};
        const userTotals = {};
        const paymentMethods = { 'Credit': 0, 'Cash': 0 };
        const yearlyCategoryCounts = {};

        expenses.forEach(expense => {
            const amount = parseFloat(expense[3]) || 0;
            const month = expense[1];
            const category = expense[2] || "Uncategorized";
            const owner = String(expense[6] || 'Unknown').trim() || 'Unknown';

            const creditStr = String(expense[4] || '').toLowerCase();
            const credit = (creditStr.includes('✓') || creditStr.includes('credit')) ? 'Credit' : 'Cash';
            const rowYear = String(expense[5] || '');

            if (isAllYears || rowYear === targetYear) {
                totalAmount += amount;

                // Monthly Totals
                if (month) monthlyTotals[month] = (monthlyTotals[month] || 0) + amount;

                // Category Totals
                categoryTotals[category] = (categoryTotals[category] || 0) + amount;
                yearlyCategoryCounts[category] = (yearlyCategoryCounts[category] || 0) + 1;

                // User Totals
                userTotals[owner] = (userTotals[owner] || 0) + amount;

                // Payment Methods
                paymentMethods[credit] += amount;
            }
        });

        const currentYearTotal = totalAmount;

        const userSpending = Object.entries(userTotals)
            .map(([u, amt]) => ({
                user: u,
                amount: amt,
                percentage: currentYearTotal > 0 ? ((amt / currentYearTotal) * 100).toFixed(1) : 0
            }))
            .sort((a, b) => b.amount - a.amount);

        // Helper to sort and format
        const topCategories = Object.entries(categoryTotals)
            .map(([cat, amt]) => ({
                category: cat,
                total: amt,
                percentage: currentYearTotal > 0 ? ((amt / currentYearTotal) * 100).toFixed(1) : 0,
                transactions: yearlyCategoryCounts[cat],
                avgPer: yearlyCategoryCounts[cat] ? amt / yearlyCategoryCounts[cat] : 0
            }))
            .sort((a, b) => b.total - a.total)
            .slice(0, 5);

        const catDist = Object.entries(categoryTotals)
            .map(([cat, amt]) => ({ category: cat, percentage: currentYearTotal > 0 ? ((amt / currentYearTotal) * 100).toFixed(1) : 0 }))
            .sort((a, b) => b.percentage - a.percentage)
            .slice(0, 5);

        const payMethods = Object.entries(paymentMethods)
            .map(([method, amt]) => ({ method: method, amount: amt, percentage: currentYearTotal > 0 ? ((amt / currentYearTotal) * 100).toFixed(1) : 0 }));

        const monthsArr = Object.entries(monthlyTotals)
            .map(([m, amt]) => ({ month: m, amount: amt }))
            .sort((a, b) => b.amount - a.amount);

        const highest = monthsArr.length > 0 ? monthsArr[0] : { month: '-', amount: 0 };
        const lowest = monthsArr.length > 0 ? monthsArr[monthsArr.length - 1] : { month: '-', amount: 0 };

        // Monthly Comparison Mockup (Trend)
        const monthlyComparison = MONTHS.map(m => {
            const amt = monthlyTotals[m] || 0;
            return {
                month: m,
                total: amt,
                dailyAvg: amt / 30, // Approx
                transactions: 0,
                categories: 0,
                trend: amt > (currentYearTotal / 12) ? 'up' : 'down'
            };
        });

        return {
            yearlyTotal: currentYearTotal,
            monthlyAverage: currentYearTotal / 12,
            highestMonth: highest,
            lowestMonth: lowest,
            categoryDistribution: catDist,
            userSpending: userSpending,
            paymentMethods: payMethods,
            monthlyComparison: monthlyComparison,
            topCategories: topCategories
        };

    } catch (e) {
        return { error: e.message };
    }
}

function getEmptySummary() {
    return {
        yearlyTotal: 0, monthlyAverage: 0, highestMonth: { month: '-', amount: 0 }, lowestMonth: { month: '-', amount: 0 },
        categoryDistribution: [], userSpending: [], paymentMethods: [], monthlyComparison: [], topCategories: []
    };
}

/**
* Fetches graph data from the 'Data' sheet.
* @param {string} type - Graph type (monthly, category, etc.)
* @param {string} year - Year filter
* @param {string} user - User filter
*/
function getGraphsData(type, year, user, requestingUser) {
    try {
        const allDataResult = getAllData(requestingUser);
        if (allDataResult.error) return { error: allDataResult.error };
        const isAllYears = (!year || year === 'all');
        const targetYear = isAllYears ? '' : String(year);
        const filteredRows = (allDataResult.allExpenses || []).filter(expense => {
            const matchesYear = isAllYears ? true : String(expense[5] || '') === targetYear;
            const matchesUser = (!user || user === 'all' || (requestingUser && !isAdminUser(requestingUser)))
                ? true
                : String(expense[6] || '').toLowerCase() === user.toLowerCase();
            return matchesYear && matchesUser;
        });

        // 1. Main Chart (Monthly Trend)
        const monthlyData = new Array(12).fill(0);
        MONTHS.forEach((m, i) => {
            monthlyData[i] = filteredRows
                .filter(r => r[1] === m)
                .reduce((sum, r) => sum + (parseFloat(r[3]) || 0), 0);
        });

        const mainChart = {
            labels: MONTHS,
            datasets: [{
                label: 'Monthly Expenses',
                data: monthlyData,
                borderColor: '#4361ee',
                backgroundColor: 'rgba(67, 97, 238, 0.1)',
                fill: true,
                tension: 0.4
            }]
        };

        // 2. Pie Chart (Category)
        const catTotals = {};
        filteredRows.forEach(r => {
            const cat = r[2] || 'Other';
            catTotals[cat] = (catTotals[cat] || 0) + (parseFloat(r[3]) || 0);
        });
        const pieChart = {
            labels: Object.keys(catTotals),
            datasets: [{
                data: Object.values(catTotals),
                backgroundColor: ['#4361ee', '#3a0ca3', '#7209b7', '#f72585', '#4cc9f0', '#fee440', '#9b5de5', '#00bbf9']
            }]
        };

        // 3. Bar Chart (Detailed Monthly)
        const barChart = {
            labels: MONTHS,
            datasets: [{
                label: 'Expenses',
                data: monthlyData,
                backgroundColor: '#3a0ca3'
            }]
        };

        // 4. Detailed Chart (Daily Pattern or Cumulative)
        // Let's do cumulative
        let cumulative = 0;
        const cumulativeData = monthlyData.map(val => {
            cumulative += val;
            return cumulative;
        });
        const detailedChart = {
            labels: MONTHS,
            datasets: [{
                label: 'Cumulative Spending',
                data: cumulativeData,
                borderColor: '#f72585',
                tension: 0.2
            }]
        };

        return {
            mainChart,
            pieChart,
            barChart,
            detailedChart
        };

    } catch (e) {
        return { error: e.message };
    }
}
/**
 * Main entry point for setting formulas, converting to values, and applying borders.
 * @param {string} monthName - The sheet name to process.
 */
function runCompleteProcess(monthName) {
    try {
        const ss = SpreadsheetApp.openById(MAIN_ID);
        let sheet = ss.getSheetByName(monthName);
        if (!sheet) throw new Error("Sheet not found: " + monthName);

        // Derived from user's provided logic
        var lastRow = Math.max(2, sheet.getLastRow());

        // Clear contents in A2:A and B2:B
        sheet.getRange('A2:A' + lastRow).clearContent();
        sheet.getRange('B2:B' + lastRow).clearContent();

        // Set the ArrayFormula in A2
        sheet.getRange('A2').setFormula('=ArrayFormula(IF(C2:C="", "", SEQUENCE(COUNTA(C2:C))))');

        // Set the ArrayFormula in B2
        sheet.getRange('B2').setFormula('=ARRAYFORMULA(IF(A2:A="-","",IF(A2:A<>"",A2:A & "-" & E2:E,"")))');

        // Force calculation
        SpreadsheetApp.flush();
        Utilities.sleep(1000); // Wait for calculation

        // Get the range with data (based on column C)
        var lastDataRow = sheet.getRange('C2:C').getValues().filter(String).length;

        if (lastDataRow > 0) {
            var dataRange = sheet.getRange('A2:B' + (lastDataRow + 1));

            // Save all formatting attributes
            var backgrounds = dataRange.getBackgrounds();
            var fontColors = dataRange.getFontColors();
            var fontFamilies = dataRange.getFontFamilies();
            var fontLines = dataRange.getFontLines();
            var fontSizes = dataRange.getFontSizes();
            var fontStyles = dataRange.getFontStyles();
            var fontWeights = dataRange.getFontWeights();
            var horizontalAlignments = dataRange.getHorizontalAlignments();
            var verticalAlignments = dataRange.getVerticalAlignments();
            var numberFormats = dataRange.getNumberFormats();
            var textStyles = dataRange.getTextStyles();
            var textDirections = dataRange.getTextDirections();
            var textRotations = dataRange.getTextRotations();
            var wrapStrategies = dataRange.getWrapStrategies();

            // Get calculated values
            var values = dataRange.getValues();

            // Clear everything to convert formula to static values
            dataRange.clear();

            // Restore values
            dataRange.setValues(values);

            // Restore all formatting
            dataRange.setBackgrounds(backgrounds);
            dataRange.setFontColors(fontColors);
            dataRange.setFontFamilies(fontFamilies);
            dataRange.setFontLines(fontLines);
            dataRange.setFontSizes(fontSizes);
            dataRange.setFontStyles(fontStyles);
            dataRange.setFontWeights(fontWeights);
            dataRange.setHorizontalAlignments(horizontalAlignments);
            dataRange.setVerticalAlignments(verticalAlignments);
            dataRange.setNumberFormats(numberFormats);
            dataRange.setTextStyles(textStyles);
            dataRange.setTextDirections(textDirections);
            dataRange.setTextRotations(textRotations);
            dataRange.setWrapStrategies(wrapStrategies);

            // Apply borders
            dataRange.setBorder(true, true, true, true, true, true);
        }

        logAction("APPLY_FORMULA", "Applied formulas to sheet: " + monthName, "N/A", "");

        return { success: true };
    } catch (e) {
        return { error: e.message };
    }
}

// --- Profile Photo Management ---
function saveProfilePhoto(username, base64Data) {
    if (!username) return { success: false, error: "Username required" };
    try {
        const props = PropertiesService.getScriptProperties();
        props.setProperty('avatar_' + username, base64Data);
        return { success: true };
    } catch (e) {
        return { success: false, error: e.toString() };
    }
}

function getProfilePhoto(username) {
    if (!username) return null;
    try {
        const props = PropertiesService.getScriptProperties();
        return props.getProperty('avatar_' + username);
    } catch (e) {
        return null;
    }
}
