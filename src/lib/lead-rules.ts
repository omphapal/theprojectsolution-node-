/**
 * Contact-form rules shared by the project-interest form and the Customize wizard.
 * They mirror the server (backend lead/LeadValidation.java), which is the authority; the browser checks only give
 * earlier feedback. Keep the two in step.
 */
const NAME = /^\p{L}[\p{L}\p{M} .'-]{1,159}$/u;
export const NAME_MESSAGE = "Enter your full name (letters only, at least 2 characters).";
export const isValidName = (v: string | undefined) => !!v && NAME.test(v.trim());
