import { body } from "express-validator";

export const userRegisterValidator = () => {
  return [
    body("email")
      .trim()
      .notEmpty()
      .withMessage("Email is required!")
      .isEmail()
      .withMessage("Email is invalid"),
    body("username")
      .trim()
      .notEmpty()
      .withMessage("Username can't be empty")
      .isLowercase()
      .withMessage("Username must be in lowerase")
      .isLength({ min: 3 })
      .withMessage("Username must atleast be 3 charater long"),
    body("password").trim().notEmpty().withMessage("Password can't be empty"),
    body("fullname").optional().trim(),
  ];
};

export const userLoginValidator = () => {
  return [
    body("email")
      .trim()
      .notEmpty()
      .withMessage("Email is required!")
      .isEmail()
      .withMessage("Email is invalid"),
    body("password").trim().notEmpty().withMessage("Password can't be empty"),
  ];
};

export const userChangeCurrentPasswordValidator = () => {
  return [
    body("oldPassword".notEmpty().withMessage("Old password is required")),
    body("newPassword".notEmpty().withMessage("New password is required")),
  ];
};

export const userForgotPasswordValidator = () => {
  return [
    body("email".notEmpty().withMessage("email is required")).isEmail().withMessage("Email is invalid"),
  ];
};

export const userResetForgotPasswordValidator = () => {
    return [
        body("newPassword").notEmpty().withMessage("Password is required")
    ]
}