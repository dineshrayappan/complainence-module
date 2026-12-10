const crypto = require('crypto');
const XLSX = require('xlsx');
const { getGhgActivityCategoryModel, getGhgActivityRecordModel } = require('../../models/ghg');
const { getUnitConversionFactor } = require('./ghgCalculationService');

const TEMPLATE_COLUMNS = [
  'Unit',
  'Department',
  'Reporting Month',
  'Reporting Year',
  'Record Date',
  'GHG Scope',
  'Activity Category',
  'Activity Name',
  'Quantity',
  'Measurement Unit',
  'Supplier/Source',
  'Reference Number',
  'Scope 2 Method',
  'Production Output Units',
  'Remarks',
];

function computeFileHash(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function normalizeScope(val) {
  const s = String(val || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (s === '1' || s === 'SCOPE1' || s === 'SCOPE_1') return 'SCOPE_1';
  if (s === '2' || s === 'SCOPE2' || s === 'SCOPE_2') return 'SCOPE_2';
  if (s === '3' || s === 'SCOPE3' || s === 'SCOPE_3') return 'SCOPE_3';
  return s;
}

function buildDuplicateFingerprint({
  unitId,
  department,
  reportingMonth,
  reportingYear,
  scope,
  activityCategory,
  activityName,
  quantity,
  measurementUnit,
  referenceNumber,
}) {
  const raw = [
    String(unitId || '').trim().toUpperCase(),
    String(department || '').trim().toLowerCase(),
    Number(reportingMonth || 0),
    Number(reportingYear || 0),
    String(scope || '').trim().toUpperCase(),
    String(activityCategory || '').trim().toLowerCase(),
    String(activityName || '').trim().toLowerCase(),
    Number(quantity || 0),
    String(measurementUnit || '').trim().toLowerCase(),
    String(referenceNumber || '').trim().toLowerCase(),
  ].join('|');
  return crypto.createHash('md5').update(raw).digest('hex');
}

function parseExcelBuffer(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Uploaded file contains no worksheets.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  const headers = rawRows.length > 0 ? Object.keys(rawRows[0]) : [];
  return { headers, rows: rawRows, sheetName: firstSheetName };
}

function autoMapRow(rawRow, columnMapping = {}) {
  const pick = (targetField, aliases = []) => {
    if (columnMapping && columnMapping[targetField]) {
      return rawRow[columnMapping[targetField]];
    }
    const keys = Object.keys(rawRow);
    for (const alias of [targetField, ...aliases]) {
      const found = keys.find(
        (k) => k.trim().toLowerCase() === alias.trim().toLowerCase()
      );
      if (found !== undefined) return rawRow[found];
    }
    return '';
  };

  return {
    unitId: pick('Unit', ['Unit ID', 'unitId', 'Factory Unit']),
    department: pick('Department', ['Dept', 'department']),
    reportingMonth: pick('Reporting Month', ['Month', 'reportingMonth']),
    reportingYear: pick('Reporting Year', ['Year', 'reportingYear']),
    recordDate: pick('Record Date', ['Date', 'recordDate']),
    scope: pick('GHG Scope', ['Scope', 'scope']),
    activityCategory: pick('Activity Category', ['Category', 'activityCategory']),
    activityName: pick('Activity Name', ['Activity', 'activityName', 'Description']),
    quantity: pick('Quantity', ['Qty', 'Amount', 'quantity']),
    measurementUnit: pick('Measurement Unit', ['UOM', 'Unit of Measure', 'measurementUnit']),
    supplierOrSource: pick('Supplier/Source', ['Supplier', 'Source', 'supplierOrSource']),
    referenceNumber: pick('Reference Number', ['Ref No', 'Invoice No', 'referenceNumber']),
    scope2Method: pick('Scope 2 Method', ['scope2Method']),
    productionOutputUnits: pick('Production Output Units', ['Production Output', 'productionOutputUnits']),
    remarks: pick('Remarks', ['Notes', 'remarks']),
  };
}

async function validateAndPreviewRows({
  rows,
  columnMapping = {},
  activeUnitId = 'UNIT-1',
  isAdminOrMultiUnit = false,
  companyDb = null,
}) {
  const CategoryModel = getGhgActivityCategoryModel(companyDb);
  const RecordModel = getGhgActivityRecordModel(companyDb);

  const categories = await CategoryModel.find({ isActive: true }).lean();
  const existingRecords = await RecordModel.find(
    { isArchived: false },
    { duplicateFingerprint: 1, recordNumber: 1 }
  ).lean();
  const existingFingerprints = new Set(existingRecords.map((r) => r.duplicateFingerprint));
  const seenInFile = new Set();

  const validRows = [];
  const invalidRows = [];
  const duplicateRows = [];

  rows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2; // Excel 1-indexed + header row
    const mapped = autoMapRow(rawRow, columnMapping);
    const errors = [];

    const unitNorm = String(mapped.unitId || activeUnitId || 'UNIT-1').trim().toUpperCase();
    const resolvedUnit =
      unitNorm === 'UNIT 2' || unitNorm === 'UNIT2' || unitNorm === 'U2' || unitNorm === 'UNIT-2'
        ? 'UNIT-2'
        : 'UNIT-1';

    if (!isAdminOrMultiUnit && activeUnitId !== 'BOTH' && resolvedUnit !== activeUnitId) {
      errors.push(`Unit '${resolvedUnit}' is outside your assigned unit '${activeUnitId}'.`);
    }

    const department = String(mapped.department || '').trim();
    if (!department) errors.push('Department is required.');

    const reportingMonth = Number(mapped.reportingMonth);
    if (!Number.isInteger(reportingMonth) || reportingMonth < 1 || reportingMonth > 12) {
      errors.push('Reporting Month must be an integer between 1 and 12.');
    }

    const reportingYear = Number(mapped.reportingYear);
    if (!Number.isInteger(reportingYear) || reportingYear < 2000 || reportingYear > 2100) {
      errors.push('Reporting Year must be a valid 4-digit year.');
    }

    let parsedDate = mapped.recordDate ? new Date(mapped.recordDate) : null;
    if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
      if (reportingYear >= 2000 && reportingMonth >= 1 && reportingMonth <= 12) {
        parsedDate = new Date(Date.UTC(reportingYear, reportingMonth - 1, 15));
      } else {
        errors.push('Record Date is invalid.');
      }
    }

    const scope = normalizeScope(mapped.scope);
    if (!['SCOPE_1', 'SCOPE_2', 'SCOPE_3'].includes(scope)) {
      errors.push(`Invalid GHG Scope '${mapped.scope}'. Expected SCOPE_1, SCOPE_2, or SCOPE_3.`);
    }

    const catName = String(mapped.activityCategory || '').trim();
    const matchedCat = categories.find(
      (c) =>
        c.scope === scope &&
        c.name.toLowerCase() === catName.toLowerCase()
    );
    if (!catName) {
      errors.push('Activity Category is required.');
    } else if (!matchedCat) {
      errors.push(`Activity Category '${catName}' is not configured under ${scope}.`);
    }

    const activityName = String(mapped.activityName || '').trim();
    if (!activityName) errors.push('Activity Name is required.');

    const quantity = Number(mapped.quantity);
    if (Number.isNaN(quantity) || quantity <= 0) {
      errors.push('Quantity must be a positive number > 0.');
    }

    const measurementUnit = String(mapped.measurementUnit || '').trim();
    if (!measurementUnit) {
      errors.push('Measurement Unit is required.');
    } else if (matchedCat) {
      const unitAllowed = matchedCat.allowedUnits.some(
        (u) => u.toLowerCase() === measurementUnit.toLowerCase() || getUnitConversionFactor(measurementUnit, u) !== null
      );
      if (!unitAllowed) {
        errors.push(
          `Unit '${measurementUnit}' is invalid for '${matchedCat.name}'. Allowed: ${matchedCat.allowedUnits.join(', ')}.`
        );
      }
    }

    const fingerprint = buildDuplicateFingerprint({
      unitId: resolvedUnit,
      department,
      reportingMonth,
      reportingYear,
      scope,
      activityCategory: matchedCat ? matchedCat.name : catName,
      activityName,
      quantity,
      measurementUnit,
      referenceNumber: mapped.referenceNumber,
    });

    const isExistingDup = existingFingerprints.has(fingerprint);
    const isFileDup = seenInFile.has(fingerprint);

    const normalized = {
      rowNumber,
      unitId: resolvedUnit,
      department,
      reportingMonth,
      reportingYear,
      recordDate: parsedDate ? parsedDate.toISOString() : null,
      scope,
      scope2Method:
        scope === 'SCOPE_2'
          ? String(mapped.scope2Method || '').toUpperCase().includes('MARKET')
            ? 'MARKET_BASED'
            : 'LOCATION_BASED'
          : 'N/A',
      activityCategory: matchedCat ? matchedCat.name : catName,
      activityName,
      quantity,
      measurementUnit,
      supplierOrSource: String(mapped.supplierOrSource || '').trim(),
      referenceNumber: String(mapped.referenceNumber || '').trim(),
      productionOutputUnits: mapped.productionOutputUnits ? Number(mapped.productionOutputUnits) : null,
      remarks: String(mapped.remarks || '').trim(),
      duplicateFingerprint: fingerprint,
    };

    if (errors.length > 0) {
      invalidRows.push({ ...normalized, rawRow, errors });
    } else if (isExistingDup || isFileDup) {
      duplicateRows.push({
        ...normalized,
        errors: [
          isExistingDup
            ? 'Duplicate record already exists in database.'
            : 'Duplicate row within the same Excel file.',
        ],
      });
    } else {
      seenInFile.add(fingerprint);
      validRows.push(normalized);
    }
  });

  return { validRows, invalidRows, duplicateRows };
}

async function generateTemplateWorkbook(companyDb = null) {
  const CategoryModel = getGhgActivityCategoryModel(companyDb);
  const categories = await CategoryModel.find({ isActive: true }).sort({ scope: 1, name: 1 }).lean();

  const wb = XLSX.utils.book_new();
  const sampleHeaderRow = [TEMPLATE_COLUMNS];
  const wsData = XLSX.utils.aoa_to_sheet(sampleHeaderRow);
  wsData['!cols'] = TEMPLATE_COLUMNS.map(() => ({ wch: 22 }));
  XLSX.utils.book_append_sheet(wb, wsData, 'GHG_Activity_Data');

  const refRows = [
    ['GHG Scope', 'Activity Category', 'Default Unit', 'Allowed Units'],
    ...categories.map((c) => [c.scope, c.name, c.defaultUnit, (c.allowedUnits || []).join(', ')]),
  ];
  const wsRef = XLSX.utils.aoa_to_sheet(refRows);
  wsRef['!cols'] = [{ wch: 15 }, { wch: 36 }, { wch: 16 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, wsRef, 'Reference_Categories');

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

function generateErrorWorkbook(errorRows = []) {
  const wb = XLSX.utils.book_new();
  const header = [
    'Row Number',
    'Unit',
    'Department',
    'Month',
    'Year',
    'Scope',
    'Category',
    'Activity Name',
    'Quantity',
    'Unit',
    'Errors',
  ];
  const data = [
    header,
    ...errorRows.map((r) => [
      r.rowNumber || '',
      r.unitId || '',
      r.department || '',
      r.reportingMonth || '',
      r.reportingYear || '',
      r.scope || '',
      r.activityCategory || '',
      r.activityName || '',
      r.quantity ?? '',
      r.measurementUnit || '',
      Array.isArray(r.errors) ? r.errors.join(' | ') : String(r.errors || ''),
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = header.map((_, i) => ({ wch: i === header.length - 1 ? 50 : 18 }));
  XLSX.utils.book_append_sheet(wb, ws, 'Import_Errors');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = {
  TEMPLATE_COLUMNS,
  computeFileHash,
  normalizeScope,
  buildDuplicateFingerprint,
  parseExcelBuffer,
  validateAndPreviewRows,
  generateTemplateWorkbook,
  generateErrorWorkbook,
};
