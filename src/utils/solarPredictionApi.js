import axios from "axios";
import { FLARE_API_URL, MAGSTORM_API_URL } from "../config/api";

const API_URL = FLARE_API_URL;

// The UI has LOW / MEDIUM / HIGH styles; an X-class (CRITICAL) result shows as HIGH,
// and flareClass still names the X-class
function normalizeRiskLevel(level) {
  const upper = level ? level.toUpperCase() : "LOW";
  return upper === "CRITICAL" ? "HIGH" : upper;
}

// Health Check
export async function fetchBackendHealth() {
  const response = await axios.get(
    `${API_URL}/health`
  );

  return {
    status: response.data.status
      ? response.data.status.toLowerCase()
      : "unknown",
    scope: response.data.scope || "",
    raw: response.data, 
  };
}

// Live Prediction
export async function fetchLivePrediction() {
  const response = await axios.post(
    `${API_URL}/api/v1/ai/predict-live`
  );

  const data = response.data;

  return {
    // CamelCase for existing consumers
    predictedLogFlux: data.predicted_log_flux,
    realSpaceFlux: data.real_space_flux,
    flareClass: data.flare_class,
    riskLevel: normalizeRiskLevel(data.risk_level),
    confidenceScore: data.confidence_score,

    anomaly: {
      quadrant:
        data.anomaly_localization?.quadrant ||
        "None",

      xPercent:
        data.anomaly_localization
          ?.x_coordinate_percent || 0,

      yPercent:
        data.anomaly_localization
          ?.y_coordinate_percent || 0,

      regionName:
        data.anomaly_localization?.region_name ||
        "Stable Matrix",
    },

    // Image the AI read, and NOAA's measured value to show next to the AI estimate
    imageSource: data.image_source || null,
    imageTime: data.image_time || null,
    measuredFlareClass: data.measured_flare_class || null,
    measuredFlux: data.measured_flux ?? null,
    measuredTime: data.measured_time || null,

    // Exact API response fields
    flare_class: data.flare_class,
    risk_level: data.risk_level,
    confidence_score: data.confidence_score,
    predicted_log_flux: data.predicted_log_flux,
    real_space_flux: data.real_space_flux,
    anomaly_localization: data.anomaly_localization || {
      quadrant: "None",
      x_coordinate_percent: 0,
      y_coordinate_percent: 0,
      region_name: "Stable Matrix",
    },
    raw: data,
  };
}

// Infrastructure & Aviation Impact (API v2)
const INFRA_API_URL = MAGSTORM_API_URL;

export async function fetchInfrastructureImpact(mode = "live", signal) {
  const response = await axios.get(
    `${INFRA_API_URL}/api/v1/infrastructure/impact?mode=${encodeURIComponent(mode)}`,
    { signal }
  );
  return response.data;
}

// Manual Image Prediction
export async function fetchManualPrediction(
  imageFile
) {
  const formData = new FormData();

  formData.append("file", imageFile);

  const response = await axios.post(
    `${API_URL}/api/v1/ai/flare-prediction`,
    formData,
    {
      headers: {
        "Content-Type":
          "multipart/form-data",
      },
    }
  );

  const data = response.data;

  return {
    predictedLogFlux: data.predicted_log_flux,
    realSpaceFlux: data.real_space_flux,
    flareClass: data.flare_class,
    riskLevel: normalizeRiskLevel(data.risk_level),
    confidenceScore: data.confidence_score,

    anomaly: {
      quadrant:
        data.anomaly_localization?.quadrant ||
        "None",

      xPercent:
        data.anomaly_localization
          ?.x_coordinate_percent || 0,

      yPercent:
        data.anomaly_localization
          ?.y_coordinate_percent || 0,

      regionName:
        data.anomaly_localization?.region_name ||
        "Stable Matrix",
    },
  };
}