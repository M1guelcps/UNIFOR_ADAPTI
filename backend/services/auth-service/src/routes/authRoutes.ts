import { Router } from "express";
import { AuthController } from "../controllers/authController.js";

const router = Router();

// Rota pública de cadastro
router.post("/register", AuthController.register);

// Rota pública de login
router.post("/login", AuthController.login);
// Recuperação pública de senha
router.post("/password/forgot", AuthController.forgotPassword);
router.post("/password/reset", AuthController.resetPassword);

// Rotas internas chamadas pelo User Service (bloqueadas no Gateway)
router.patch("/internal/users/:id", AuthController.internalUpdate);
router.delete("/internal/users/:id", AuthController.internalDelete);


export const authRoutes = router;

export default router;
