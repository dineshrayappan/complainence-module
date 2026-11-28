const Unit = require('../models/Unit');
const { isMongoConnected, connectDB } = require('../config/db');
const { logEvent } = require('../utils/eventLogger');
const {
  getComplaintModel,
  getUserModel,
  getTaskModel,
  getRootUnitModel,
  getCanonicalUnitId,
  getCanonicalUnitName,
} = require('../models/unitModels');

// Default units for Esstee (2 plants); new companies start with 1 default unit until Admin adds more
const ESSTEE_DEFAULT_UNITS = [
  {
    unitId: 'UNIT-1',
    name: 'Unit 1',
    code: 'U1',
    description: 'Primary Plant / Unit 1 Facility',
    isActive: true,
  },
  {
    unitId: 'UNIT-2',
    name: 'Unit 2',
    code: 'U2',
    description: 'Secondary Plant / Unit 2 Facility',
    isActive: true,
  },
];

const SINGLE_DEFAULT_UNIT = [
  {
    unitId: 'UNIT-1',
    name: 'Unit 1',
    code: 'U1',
    description: 'Primary Plant / Main Facility',
    isActive: true,
  },
];

// Helper: Ensure default units exist in the active company's DB
const ensureDefaultUnits = async (req = null) => {
  if (!isMongoConnected()) {
    await connectDB();
  }
  if (isMongoConnected()) {
    const UnitModel = getRootUnitModel(req?.companyDb || null);
    const isEsstee = !req?.company || req.company.slug === 'esstee';
    const existingCount = await UnitModel.countDocuments({});
    if (existingCount === 0) {
      const defaults = isEsstee ? ESSTEE_DEFAULT_UNITS : SINGLE_DEFAULT_UNIT;
      for (const u of defaults) {
        await UnitModel.findOneAndUpdate(
          { unitId: u.unitId },
          { $setOnInsert: u },
          { upsert: true, new: true }
        );
      }
    } else if (isEsstee) {
      for (const u of ESSTEE_DEFAULT_UNITS) {
        await UnitModel.findOneAndUpdate(
          { unitId: u.unitId },
          { $setOnInsert: u },
          { upsert: true, new: true }
        );
      }
    }
  }
};

// @desc    Get all units for the active company with real-time stats
// @route   GET /api/units
// @access  Authenticated / Public
const getUnits = async (req, res) => {
  try {
    await ensureDefaultUnits(req);

    const isEsstee = !req.company || req.company.slug === 'esstee';
    const fallbackDefaults = isEsstee ? ESSTEE_DEFAULT_UNITS : SINGLE_DEFAULT_UNIT;
    let units = fallbackDefaults.map((u, i) => ({ ...u, _id: `unit_${i + 1}`, id: u.unitId }));

    if (isMongoConnected()) {
      try {
        const UnitModel = getRootUnitModel(req.companyDb);
        const dbUnits = await UnitModel.find({ isActive: { $ne: false } }).sort({ unitId: 1 }).lean();
        if (dbUnits && dbUnits.length > 0) {
          units = dbUnits;
        }
      } catch (e) {}

      // Calculate real counts from unit-specific collections
      units = await Promise.all(
        units.map(async (unit) => {
          const canonId = unit.unitId ? String(unit.unitId).toUpperCase().trim() : 'UNIT-1';
          const ComplaintModel = getComplaintModel(canonId, req.companyDb);
          const UserModel = getUserModel(canonId, req.companyDb);
          const TaskModel = getTaskModel(canonId, req.companyDb);

          const ncCount = await ComplaintModel.countDocuments({ isDeleted: { $ne: true } });
          const userCount = await UserModel.countDocuments({ isDeleted: { $ne: true } });
          const taskCount = await TaskModel.countDocuments({});

          return {
            ...unit,
            id: unit._id ? unit._id.toString() : canonId,
            unitId: canonId,
            name: unit.name || getCanonicalUnitName(canonId),
            stats: {
              ncCount,
              userCount,
              taskCount,
            },
          };
        })
      );
    }

    res.status(200).json({
      success: true,
      data: units,
      unassigned: {
        ncCount: 0,
        userCount: 0,
        taskCount: 0,
      },
    });
  } catch (error) {
    console.error('[UnitController] Error in getUnits:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch units',
      error: error.message,
    });
  }
};

// @desc    Create a new unit in the active company database
// @route   POST /api/units
// @access  Company Admin only
const createUnit = async (req, res) => {
  try {
    const { unitId, name, code, description, address } = req.body;
    if (!unitId || !name) {
      return res.status(400).json({
        success: false,
        message: 'Unit ID and Unit Name are required.',
      });
    }

    if (!isMongoConnected()) {
      await connectDB();
    }
    if (!isMongoConnected()) {
      return res.status(500).json({
        success: false,
        message: 'Database connection required to create a unit.',
      });
    }

    const UnitModel = getRootUnitModel(req.companyDb);
    const cleanUnitId = String(unitId).trim().toUpperCase();
    const existing = await UnitModel.findOne({ unitId: cleanUnitId });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: `Unit '${cleanUnitId}' already exists.`,
      });
    }

    const created = await UnitModel.create({
      unitId: cleanUnitId,
      name: String(name).trim(),
      code: code ? String(code).trim().toUpperCase() : cleanUnitId,
      description: description ? String(description).trim() : '',
      address: address ? String(address).trim() : '',
      isActive: true,
    });

    res.status(201).json({
      success: true,
      message: `Unit '${created.name}' created successfully.`,
      data: created,
    });
  } catch (error) {
    console.error('[UnitController] Error in createUnit:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create unit',
      error: error.message,
    });
  }
};

// @desc    Update unit
// @route   PUT /api/units/:id
// @access  Company Admin only
const updateUnit = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, description, address, isActive } = req.body;
    const cleanId = String(id || '').trim().toUpperCase();

    if (isMongoConnected()) {
      const UnitModel = getRootUnitModel(req.companyDb);
      const unit = await UnitModel.findOne({ unitId: cleanId });
      if (!unit) {
        return res.status(404).json({
          success: false,
          message: 'Unit not found',
        });
      }

      if (name) unit.name = name.trim();
      if (typeof code !== 'undefined') unit.code = code.trim().toUpperCase();
      if (typeof description !== 'undefined') unit.description = description.trim();
      if (typeof address !== 'undefined') unit.address = address.trim();
      if (typeof isActive !== 'undefined') unit.isActive = Boolean(isActive);

      await unit.save();

      return res.status(200).json({
        success: true,
        message: 'Unit updated successfully',
        data: unit,
      });
    }

    res.status(500).json({
      success: false,
      message: 'Database connection required to update unit.',
    });
  } catch (error) {
    console.error('[UnitController] Error in updateUnit:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update unit',
      error: error.message,
    });
  }
};

// @desc    Get unassigned records (all assigned to Unit 1 during migration)
// @route   GET /api/units/unassigned
// @access  Company Admin only
const getUnassignedRecords = async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      complaints: [],
      users: [],
      tasks: [],
    },
    counts: {
      complaints: 0,
      users: 0,
      tasks: 0,
    },
  });
};

// @desc    Assign unassigned records to a specific unit
// @route   POST /api/units/assign-records
// @access  Company Admin only
const assignRecords = async (req, res) => {
  res.status(200).json({
    success: true,
    message: 'All records are already partitioned into Unit 1 and Unit 2.',
    updatedCounts: {
      complaints: 0,
      users: 0,
      tasks: 0,
    },
  });
};

module.exports = {
  getUnits,
  createUnit,
  updateUnit,
  getUnassignedRecords,
  assignRecords,
  ensureDefaultUnits,
};
