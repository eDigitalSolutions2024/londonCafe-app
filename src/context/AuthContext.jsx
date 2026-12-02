import React, { createContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { me } from "../api/auth";

export const AuthContext = createContext(null);

const TOKEN_KEY = "londoncaf_token";

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  async function signIn(newToken, newUser) {
    setToken(newToken);
    setUser(newUser);
    await AsyncStorage.setItem(TOKEN_KEY, newToken);
  }

  async function signOut() {
    setToken(null);
    setUser(null);
    await AsyncStorage.removeItem(TOKEN_KEY);
  }

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(TOKEN_KEY);
        if (!saved) return;
        setToken(saved);

        const data = await me(saved);
        setUser(data.user);
        // Sesión deslizante: el server manda un token renovado en cada /me.
        if (data?.token && data.token !== saved) {
          setToken(data.token);
          await AsyncStorage.setItem(TOKEN_KEY, data.token);
        }
      } catch (e) {
        // Solo se cierra la sesión si el server rechaza el token (401).
        // Antes CUALQUIER error (sin internet, server reiniciando, 500)
        // borraba el token y mandaba al cliente a iniciar sesión de nuevo.
        if (e?.status === 401) {
          await AsyncStorage.removeItem(TOKEN_KEY);
          setToken(null);
          setUser(null);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Si al abrir no hubo internet, el token se conserva pero `user` queda en
  // null -- reintenta /me unas veces en segundo plano hasta cargarlo.
  useEffect(() => {
    if (loading || !token || user) return;
    let tries = 0;
    let alive = true;
    const id = setInterval(async () => {
      tries += 1;
      try {
        const data = await me(token);
        if (!alive) return;
        setUser(data.user);
        if (data?.token && data.token !== token) {
          setToken(data.token);
          await AsyncStorage.setItem(TOKEN_KEY, data.token);
        }
        clearInterval(id);
      } catch (e) {
        if (e?.status === 401) {
          clearInterval(id);
          await signOut();
        } else if (tries >= 10) {
          clearInterval(id);
        }
      }
    }, 15000);
    return () => {
      alive = false;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, token, user]);

  useEffect(() => {
    // si no había token guardado, igual quitamos loading
    if (token === null) setLoading(false);
  }, [token]);

  const value = useMemo(
    () => ({ token, user, loading, signIn, signOut, setUser }),
    [token, user, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
