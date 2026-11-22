import { body } from "express-validator";
import { ACTIVITY_CATEGORY_ENUM, ACTIVITY_DIFFICULTY_ENUM } from "./enums.js";

const validateActivityObject = (value, required) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("activity must be an object");
  }
  if (required && !value.title) {
    throw new Error("title is required");
  }
  if (required && !value.instructions && !value.description) {
    throw new Error("instructions or description is required");
  }
  if (required && !value.durationMinutes) {
    throw new Error("durationMinutes is required");
  }
  if (
    value.minAge !== undefined &&
    value.minAge !== null &&
    value.maxAge !== undefined &&
    value.maxAge !== null &&
    Number(value.minAge) > Number(value.maxAge)
  ) {
    throw new Error("minAge cannot be greater than maxAge");
  }
  return true;
};

export const activityRules = (required, prefix = "") => {
  const field = (name) => `${prefix}${name}`;
  const text = (name) =>
    required
      ? body(field(name)).isString().trim().notEmpty()
      : body(field(name)).optional({ values: "null" }).isString().trim().notEmpty();
  const optionalText = (name) =>
    body(field(name)).optional({ values: "null" }).isString().trim();

  const rules = [
    text("title"),
    body(field("instructions"))
      .optional({ values: "null" })
      .isString()
      .trim()
      .notEmpty(),
    optionalText("description"),
    body(field("category"))
      .optional({ values: "null" })
      .isString()
      .trim()
      .toUpperCase()
      .isIn(ACTIVITY_CATEGORY_ENUM),
    body(field("developmentalArea"))
      .optional({ values: "null" })
      .isString()
      .trim()
      .notEmpty(),
    optionalText("materials"),
    optionalText("mediaReference"),
    body(field("minAge"))
      .optional({ values: "null" })
      .isInt({ min: 0, max: 216 }),
    body(field("maxAge"))
      .optional({ values: "null" })
      .isInt({ min: 0, max: 216 }),
  ];

  if (required) {
    rules.push(body(field("durationMinutes")).isInt({ min: 1, max: 240 }).toInt());
  } else {
    rules.push(
      body(field("durationMinutes"))
        .optional()
        .isInt({ min: 1, max: 240 })
        .toInt(),
    );
  }

  rules.push(
    body(field("difficultyLevel"))
      .optional()
      .isString()
      .trim()
      .toUpperCase()
      .isIn(ACTIVITY_DIFFICULTY_ENUM),
  );

  const customRule = prefix ? body(prefix.replace(/\.$/, "")) : body();
  rules.push(customRule.custom((value) => validateActivityObject(value, required)));

  return rules;
};

export const specialistNotesRule = (field = "specialistNotes") =>
  body(field)
    .optional({ values: "null" })
    .custom((value) => {
      if (typeof value === "string") return true;
      if (!value || typeof value !== "object" || Array.isArray(value)) return false;
      return Object.values(value).every(
        (note) => typeof note === "string" || note === null,
      );
    });

const idArrayRules = (field) => [
  body(field).optional().isArray(),
  body(`${field}.*`).isString().trim().notEmpty(),
];

export const noteActivitySelectionRules = ({
  includeCurrentChanges = false,
  includeNewActivities = true,
} = {}) => {
  const rules = [...idArrayRules("activityIds")];

  if (includeCurrentChanges) {
    rules.push(...idArrayRules("addActivityIds"));
    rules.push(...idArrayRules("removeActivityIds"));
  }

  if (includeNewActivities) {
    rules.push(body("newActivities").optional().isArray());
    rules.push(
      body("newActivities.*")
        .optional({ values: "null" })
        .custom((value) => validateActivityObject(value, true)),
    );
    rules.push(...activityRules(true, "newActivities.*."));
  }

  rules.push(specialistNotesRule());

  return rules;
};
