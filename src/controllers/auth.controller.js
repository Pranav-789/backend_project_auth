import { User } from "../models/user.models.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import jwt from "jsonwebtoken"

import { emailVerificationMailgenContent, forgotPasswordMailgenContent, sendEmail } from "../utils/mail.js";

const generateAccessAndRefreshTokens = async (userId) => {
  try {
    const user = await User.findById(userId);
    const accessToken = user.generateAccessToken();
    const refreshToken = user.generateRefreshToken();

    user.refreshToken = refreshToken;
    await user.save({ validateBeforeSave: false });
    return { accessToken, refreshToken };
  } catch (error) {
    throw new ApiError(500, "Something went wrong while generating tokens");
  }
};

const registerUser = asyncHandler(async (req, res) => {
  const { email, username, password, role } = req.body;

  const existingUser = await User.find({
    $or: [{ username }, { email }],
  });

  if (existingUser.length > 0) {
    throw new ApiError(409, "User with the email or username already exists");
  }

  const user = new User({
    email,
    password,
    username,
    isEmialVerified: false,
  });
  await user.save({ validateBeforeSave: false });

  const { unHashedToken, hashedToken, tokenExpiry } =
    user.generateTemporaryToken();

  user.emailVerificationToken = hashedToken;
  user.emailVerificationExpiry = tokenExpiry;

  await user.save({ validateBeforeSave: false });

  await sendEmail({
    email: user?.email,
    subject: "Please verify your email",
    mailgenContent: emailVerificationMailgenContent(
      user.username,
      `${req.protocol}://${req.get("host")}/api/v1/users/verify-email/${unHashedToken}`,
    ),
  });

  const createdUser = await User.findById(user._id).select(
    "-password -refreshToken -emailVerificationToken -emailVerificationExpiry",
  );

  if (!createdUser) {
    throw new ApiError(500, "Something went wrong while registering the user");
  }
  return res
    .status(201)
    .json(
      new ApiResponse(
        200,
        { user: createdUser },
        "User registered successfully and verification email has been sent on your email",
      ),
    );
});

const login = asyncHandler(async(req, res) => {
  const {email, password} = req.body

  if(!email){
    throw new ApiError(400, "Email is required")
  }
  
  const user = await User.findOne({email})

  if(!user){
    throw new ApiError(400, "User does not exist");
  }

  const isPasswordValid =  await user.isPasswordCorrect(password)

  if(!isPasswordValid){
    throw new ApiError(400, "Invalid credentials")
  }

  const {accessToken, refreshToken} = await generateAccessAndRefreshTokens(user._id);

  const loggedInUser = await User.findById(user._id).select(
    "-password -refreshToken -emailVerificationToken -emailVerificationExpiry",
  )

  const options = {
    httpOnly: true,
    secure: true
  }

  return res
    .status(200)
    .cookie("accessToken", accessToken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(
      new ApiResponse(
        200,
        {
          user: loggedInUser,
          accessToken,
          refreshToken
        },
        "User logged in sucess"
      )
    )
})

const logoutUser = asyncHandler(async(req, res) => {
  await User.findByIdAndUpdate(
    req.user._id,
    {
      $set: {
        refreshToken: "",
      },
    },
    {
      new: true,
    },
  );
  const options = {
    httpOnly: true,
    secure: true
  }

  return res.status(200)
            .clearCookie("accessToken", options)
            .clearCookie("refreshToken", options)
            .json(
              new ApiResponse(200, {}, "user logged out successfully")
            )
})

const getCurentUser = asyncHandler(async (req, res) => {
  return res.status(200).json(new ApiResponse(200, req.user, "Current user fethed sucessfully"))
})

const verifyEmail = asyncHandler(async (req, res) => {
  const verificationToken = req.params

  if(!verificationToken){
    throw new ApiError(400, "Email verification token is missing")
  }

  let hashedToken = crypto.createHash("sha256").update(verificationToken).digest("hex")

  const user = await User.findOne({
    emailVerificationToken: hashedToken,
    emailVerificationExpiry: {$gt: Date.now()}
  })

  if(!user){
    throw new ApiError(400, "User not found error!")
  }
  user.emailVerificationToken = undefined
  user.emailVerificationExpiry = undefined
  user.isEmialVerified = true

  await user.save({validateBeforeSave: false})

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        isEmialVerified: true
      },
      "Email is verified"
    )
  )
})

  const resendEmailVerifiation = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user?._id)

    if(!user){
      throw new ApiError(404, "User does not exist")
    }

    if(user.isEmialVerified){
      throw new ApiError(409, 'User is not verified')
    }

    const { unHashedToken, hashedToken, tokenExpiry } =
      user.generateTemporaryToken();

    user.emailVerificationToken = hashedToken;
    user.emailVerificationExpiry = tokenExpiry;

    await user.save({ validateBeforeSave: false });

    await sendEmail({
      email: user?.email,
      subject: "Please verify your email",
      mailgenContent: emailVerificationMailgenContent(
        user.username,
        `${req.protocol}://${req.get("host")}/api/v1/users/verify-email/${unHashedToken}`,
      ),
    });

    return res.status(200).json(
      new ApiResponse(
        200, {}, "Mail has been sent to your email id."
      )
    )
  })

    const refreshAccessToken = asyncHandler(async (req, res) => {
      const incomingRefreshToken = req.cookie.refreshToken || req.body.refreshToken

      if(!incomingRefreshToken){
        throw new ApiError(401, "Unauthorized access")
      }

      try {
        const decodedToken = jwt.verify(incomingRefreshToken, process.env.REFRESH_TOKEN_SECRET)

        const user = await User.findById(decodedToken?._id)

        if(!user){
          throw new ApiError(401, "Invalid refresh token");
        }

        if (incomingRefreshToken !== user?.refreshToken) {
         throw new ApiError(401, "Refresh token is expired");
        }

        const options = {
          httpOnly: true,
          secure: true
        }

        const {accessToken, refreshToken: newRefreshToken} = await generateAccessAndRefreshTokens(user._id)

        user.refreshToken = newRefreshToken;
        await user.save()

        return res.status(200).cookie("accessToken", accessToken, options).cookie("refreshToken", newRefreshToken, options)
                  .json(
                    new ApiResponse(
                      200,
                      {accessToken, refreshToken: newRefreshToken},
                      "Access token refreshed"
                    )
                  )
      } catch (error) {
        throw new ApiError(401, "Invalid Refresh token")
      }
    })

    const forgotPasswordRequest = asyncHandler(async (req, res) => {
      const {email} = req.body

      const user = await User.findOne({email})

      if(!user){
        throw new ApiError(404, 'user does not exist')
      }

      const {unHashedToken, hashedToken, tokenExpiry} = user.generateTemporaryToken()

      user.forgotPasswordToken = hashedToken
      user.forgotPasswordExpiry = tokenExpiry

      await user.save({validateBeforeSave: false})

      await sendEmail({
        email: user?.email,
        subject: "Password reset request",
        mailgenContent: forgotPasswordMailgenContent(
          user.username,
          `${process.env.FORGOT_PASSWORD_REDIRET_URL}/${unHashedToken}`,
        ),
      });

      res.status(200).json(new ApiResponse(200, {}, "Password reset mail has been sent on email id"))
    })

    const resetPassword = asyncHandler(async (req, res) => {
      const {resetToken} = req.params
      const {newPassword} = req.body

      let hashedToken = crypto.createHash("sha256").update(resetToken).digest("hex")

      const user = await User.findOne({forgotPasswordToken: hashedToken,
        forgotPasswordExpiry: {$gt: Date.now()}
      })

      if(!user){
        throw new ApiError(489, "Token is invalid or expired")
      }

      user.forgotPasswordExpiry = undefined
      user.forgotPasswordToken = undefined

      user.password = newPassword

      await user.save({validateBeforeSave: false})

      return res.status(200).json(new ApiResponse(200, {}, "Password reset successfull"))
    })
    
    const changePassword = asyncHandler(async(req, res)=>{
      const {oldPassword, newPassword} = req.body

      const user = await User.findById(req.user?._id)

      const isPasswordValid = await user.isPasswordCorrect(oldPassword)

      if(!isPasswordValid){
        throw new ApiError(400, "Invalid or incorrect")
      }

      user.password = newPassword
      await user.save({validateBeforeSave: false})

      return res.status(200).json(new ApiResponse(200, {}, "Password changed successfully"));
    })

      // const getCurentUser = async(async (req, res) => {})

export {
  registerUser,
  login,
  logoutUser,
  getCurentUser,
  verifyEmail,
  resendEmailVerifiation,
  refreshAccessToken,
  forgotPasswordRequest,
  resetPassword,
  changePassword
};