import Mailgen from "mailgen";
import nodemailer from 'nodemailer'

export const sendEmail = async(options)=>{
  const mailGenerator = new Mailgen({
    theme: "default",
    product:{
      name:"Task manager",
      link:"https://example.com"
    }
  })

  const emailTextual = mailGenerator.generatePlaintext(options.mailgenContent);
  const emailHtml = mailGenerator.generate(options.mailgenContent)

  const transporter = nodemailer.createTransport({
    host: process.env.MAILTRAP_SMTP_HOST,
    port: process.env.MAILTRAP_SMTP_PORT,
    auth: {
      user: process.env.MAILTRAP_SMTP_USERNAME,
      pass: process.env.MAILTRAP_SMTP_PASSWORD,
    },
  });

  const mail = {
    from: "mail.taskmanager@example.com",
    to: options.email,
    subject: options.subject,
    text: emailTextual,
    html: emailHtml
  }

  try {
    await transporter.sendMail(mail)
  } catch (error) {
    console.error("email service failed");
    console.error("Error:", error)
  }
}


const generateMailgenContent = (username, intro, instructions, buttonText, buttonLink) => ({
  body: {
    name: username,
    intro,
    action: {
      instructions,
      button: {
        color: "#1aae5aff",
        text: buttonText,
        link: buttonLink,
      },
    },
    outro:
      "Need help, or have a question? Just reply to this email — we'd love to help.",
  },
});

export const emailVerificationMailgenContent = (username, verificationUrl) =>
  generateMailgenContent(
    username,
    "Welcome to our App! We're excited to have you on board.",
    "To verify your email, please click the button below:",
    "Verify your email",
    verificationUrl,
  );

export const forgotPasswordMailgenContent = (username, passwordResetUrl) =>
  generateMailgenContent(
    username,
    "You requested a password reset for your account.",
    "Click the button below to reset your password:",
    "Reset your password",
    passwordResetUrl,
  );
