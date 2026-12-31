import { Tabs } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";

export default function TabLayout() {
  const { colors, theme } = useTheme();

  return (
    <>
      <StatusBar style={theme === "light" ? "dark" : "light"} />
      <Tabs
        screenOptions={({ route }) => ({
          headerShown: true,
          headerStyle: {
            backgroundColor: colors.cardBg,
          },
          headerTintColor: colors.text,
          headerTitleStyle: {
            fontWeight: "700",
          },
          tabBarStyle: {
            backgroundColor: colors.cardBg,
            borderTopColor: colors.border,
            borderTopWidth: 1,
            height: 60,
            paddingBottom: 8,
            paddingTop: 8,
          },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.subText,
          tabBarIcon: ({ focused, color, size }) => {
            let iconName: keyof typeof Ionicons.glyphMap = "albums-outline";

            if (route.name === "projects") {
              iconName = focused ? "folder" : "folder-outline";
            } else if (route.name === "chat") {
              iconName = focused ? "chatbubbles" : "chatbubbles-outline";
            } else if (route.name === "settings") {
              iconName = focused ? "settings" : "settings-outline";
            }

            return (
              <Ionicons
                name={iconName}
                size={size}
                color={typeof color === "string" ? color : colors.subText}
              />
            );
          },
        })}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Sign In",
            href: null,
          }}
        />
        <Tabs.Screen
          name="projects"
          options={{
            title: "Projects",
          }}
        />
        <Tabs.Screen
          name="chat"
          options={{
            title: "AI Chat",
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: "Settings",
          }}
        />
        <Tabs.Screen
          name="settings/profile"
          options={{
            href: null,
            title: "Profile Settings",
          }}
        />
        <Tabs.Screen
          name="settings/ai-provider"
          options={{
            href: null,
            title: "AI Provider Settings",
          }}
        />
        <Tabs.Screen
          name="auth/callback"
          options={{
            href: null,
          }}
        />
      </Tabs>
    </>
  );
}
