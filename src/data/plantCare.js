// Plant-care configuration: default soil moisture threshold per plant type.
// The robot waters when measured moisture falls BELOW the plant's threshold.
// STARTING POINTS ONLY: percentages depend on how your soil sensor is calibrated
// (dry/wet ADC values), so tune them against your own sensor before relying on them.
// A Firebase node `plantCareConfig` with the same shape overrides these at runtime.
export const PLANT_CARE = {
  succulent: { label: 'Succulent', threshold: 20 },
  foliage: { label: 'Indoor foliage', threshold: 40 },
  herb: { label: 'Herb', threshold: 50 },
  flowering: { label: 'Flowering', threshold: 50 },
  fern: { label: 'Fern', threshold: 60 },
  vegetable: { label: 'Vegetable', threshold: 55 },
  other: { label: 'Other', threshold: 40 },
}

// Old plants stored free-text types; match them to a config entry by label.
export const typeKeyOf = (plant, care) =>
  plant.typeKey || Object.keys(care).find(k => care[k].label.toLowerCase() === (plant.type || '').toLowerCase()) || 'other'