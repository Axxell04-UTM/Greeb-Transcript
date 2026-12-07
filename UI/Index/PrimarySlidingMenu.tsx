import { SlidingBottomMenu } from "@/components/SlidingBottomMenu";
import WebSocketService from "@/services/WebSocketService";
import {
  Camera,
  CircleCheck,
  CircleX,
  Key,
  MessagesSquare,
  QrCode,
  User,
} from "@tamagui/lucide-icons";
import * as Clipboard from "expo-clipboard";
import React, { useEffect, useRef, useState } from "react";
import { Keyboard, ToastAndroid } from "react-native";
import type { TextInputInstance } from "react-native";
import {
  Button,
  Input,
  Label,
  Paragraph,
  RadioGroup,
  Spinner,
  Switch,
  Text,
  XStack,
  YStack,
} from "tamagui";

interface PrimarySlidingMenuProps {
  roomName: string;
  roomPass: string;
  alias: string;
  isVisible: boolean;
  toggleIsVisible: (visible?: boolean) => void;
  autoScroll: boolean;
  accumulatedMessages: boolean;
  toggleAccumulatedMessages: (value?: boolean) => void;
  toggleAutoScroll: (value?: boolean) => void;
  wsConnected: boolean;
  loadingConnection: boolean;
  wsService: WebSocketService;
  speechRecognitionUsedModel: "expo" | "vosk";
  setRoomName: (text: string) => void;
  setRoomPass: (text: string) => void;
  setAlias: (text: string) => void;
  connectWs: (action: "create" | "join") => void;
  disconnectWs: () => void;
  toggleQRIsVisible: (visible?: boolean) => void;
  toggleScanIsVisible: (visible?: boolean) => void;
  changeSpeechRecognitionUsedModel: (model: "expo" | "vosk") => void;
}

export const PrimarySlidingMenu = React.memo(
  ({
    roomName,
    roomPass,
    alias,
    isVisible,
    toggleIsVisible,
    autoScroll,
    toggleAutoScroll,
    accumulatedMessages,
    toggleAccumulatedMessages,
    wsConnected,
    loadingConnection,
    setRoomName,
    setRoomPass,
    setAlias,
    connectWs,
    wsService,
    speechRecognitionUsedModel,
    disconnectWs,
    toggleQRIsVisible,
    toggleScanIsVisible,
    changeSpeechRecognitionUsedModel,
  }: PrimarySlidingMenuProps) => {
    const [slidingMenuPosition, setSlidingMenuPosition] = useState(0);

    const [userIDQRIsVisible, setUserIDQRIsVisible] = useState(false);

    // Tamagui 1.x tipa el ref como el componente; en runtime es la instancia de RN.
    const input2 = useRef<Input>(null);
    const input3 = useRef<Input>(null);

    // Toggle Functions
    function toggleUserIDQRIsVisible(visible?: boolean) {
      if (visible !== undefined) {
        setUserIDQRIsVisible(visible);
      } else {
        setUserIDQRIsVisible((prev) => !prev);
      }
    }

    // Handle Functions
    function handleRoomName(text: string) {
      text = text.replaceAll(" ", "_").trim();
      setRoomName(text);
    }

    function handleAlias(text: string) {
      text = text.trim();
      setAlias(text);
    }

    function handleConnectWs(action: "create" | "join") {
      console.log("Loading Connection: " + wsService.loadingConnection);
      if (wsConnected) {
        disconnectWs();
      } else if (!wsService.loadingConnection) {
        connectWs(action);
      }
      console.log("Loading Connection: " + wsService.loadingConnection);
      Keyboard.dismiss();
    }

    function handleViewQR() {
      if (roomName === "") {
        ToastAndroid.show("Nombre de sala requerido", ToastAndroid.SHORT);
        return;
      }
      if (roomPass === "") {
        ToastAndroid.show("Contaseña de sala requerido", ToastAndroid.SHORT);
        return;
      }
      if (alias === "") {
        ToastAndroid.show("Alias requerido para ingresar", ToastAndroid.SHORT);
        return;
      }
      toggleQRIsVisible(true);
      Keyboard.dismiss();
    }

    // Clipborad functions
    const copyToClipboard = async (text: string) => {
      await Clipboard.setStringAsync(text);
    };

    // Effects
    useEffect(() => {
      if (userIDQRIsVisible) {
        setSlidingMenuPosition(0);
      } else {
        setSlidingMenuPosition(1);
      }
    }, [userIDQRIsVisible]);

    // useEffect(() => {
    //   Keyboard.addListener("keyboardWillShow", () => {
    //     console.log("Keeeey");
    //     setSlidingMenuPosition(0);
    //   });
    //   return () => {
    //     Keyboard.removeAllListeners("keyboardWillShow");
    //   };
    // }, []);

    useEffect(() => {
      console.log(isVisible);
    }, [isVisible]);

    if (!isVisible) return null;

    return (
      <SlidingBottomMenu
        isVisible={isVisible}
        position={slidingMenuPosition}
        toggleIsVisible={toggleIsVisible}
        setPosition={setSlidingMenuPosition}
        title="Opciones"
        snapPoints={[95, 80]}
        initPosition={1}
      >
        <YStack gap={30} overflow="scroll">
          <YStack
            gap={10}
            borderWidth={1}
            borderColor={"$borderColorHover"}
            p={10}
            rounded={"$4"}
          >
            <XStack items={"center"} gap={10}>
              <Paragraph
                color={"$color08"}
                style={{ fontFamily: "DMSans_600SemiBold" }}
              >
                Sala
              </Paragraph>
              <Paragraph
                ml={"auto"}
                color={"$color08"}
                style={{ fontFamily: "DMSans_600SemiBold" }}
              >
                En línea
              </Paragraph>
              {loadingConnection ? (
                <Spinner color={"$white1"} size="small" />
              ) : wsConnected ? (
                <CircleCheck color={"$green10"} size={20} />
              ) : (
                <CircleX color={"$red11"} size={20} />
              )}
            </XStack>
            <YStack gap={10}>
              <YStack gap={"$4"}>
                <YStack flex={1} gap={"$2"}>
                  <XStack gap={"$2"} items={"center"}>
                    <MessagesSquare color={"$color06"} />
                    <Input
                      flex={1}
                      placeholder="Nombre de la sala"
                      value={roomName}
                      onChangeText={(text) => handleRoomName(text)}
                      disabled={wsConnected}
                      onFocus={() => setSlidingMenuPosition(0)}
                      returnKeyType="next"
                      onSubmitEditing={() => (input2.current as unknown as TextInputInstance | null)?.focus()}
                      submitBehavior="submit"
                      style={{ fontFamily: "DMSans_400Regular" }}
                    />
                  </XStack>
                  <XStack gap={"$2"} items={"center"}>
                    <Key color={"$color06"} />
                    <Input
                      ref={input2}
                      flex={1}
                      placeholder="Contraseña de la sala"
                      textContentType="password"
                      keyboardType="visible-password"
                      value={roomPass}
                      onChangeText={(text) => setRoomPass(text)}
                      disabled={wsConnected}
                      onFocus={() => setSlidingMenuPosition(0)}
                      returnKeyType="next"
                      onSubmitEditing={() => (input3.current as unknown as TextInputInstance | null)?.focus()}
                      submitBehavior="submit"
                      style={{ fontFamily: "DMSans_400Regular" }}
                    />
                  </XStack>
                </YStack>
                <XStack gap={"$2"}>
                  <XStack gap={"$2"} items={"center"} flex={1}>
                    <User color={"$color06"} />
                    <Input
                      ref={input3}
                      flex={1}
                      placeholder="Alias"
                      value={alias}
                      onChangeText={(text) => handleAlias(text)}
                      disabled={wsConnected}
                      onFocus={() => setSlidingMenuPosition(0)}
                      style={{ fontFamily: "DMSans_400Regular" }}
                    />
                    {!wsConnected ? (
                      <Button
                        p={"$1"}
                        chromeless
                        onPress={() => toggleScanIsVisible(true)}
                      >
                        <Camera size={"$3"} />
                      </Button>
                    ) : (
                      <Button
                        p={"$1"}
                        chromeless
                        onPress={() => {
                          handleViewQR();
                        }}
                      >
                        <QrCode size={"$3"} />
                      </Button>
                    )}
                  </XStack>
                </XStack>
              </YStack>
              {/* {!wsConnected && (
                <XStack items={"center"} justify={"space-around"} gap={5}>
                  <Button
                    p={"$1"}
                    chromeless
                    onPress={() => {
                      handleViewQR();
                    }}
                  >
                    <QrCode size={"$3"} />
                  </Button>
                  <Button
                    p={"$1"}
                    chromeless
                    onPress={() => toggleScanIsVisible(true)}
                  >
                    <Camera size={"$3"} />
                  </Button>
                </XStack>
              )} */}
              <XStack items={"center"} gap={5}>
                {!wsConnected && (
                  <Button
                    flex={1}
                    onPress={() => handleConnectWs("create")}
                    variant="outlined"
                  >
                    <Text style={{ fontFamily: "DMSans_600SemiBold" }}>
                      {wsConnected ? "Desconectar" : "Crear sala"}
                    </Text>
                  </Button>
                )}
                <Button flex={1} onPress={() => handleConnectWs("join")}>
                  <Text style={{ fontFamily: "DMSans_600SemiBold" }}>
                    {wsConnected ? "Desconectar" : "Unirse a sala"}
                  </Text>
                </Button>
              </XStack>
            </YStack>
          </YStack>
          {/* <YStack
            gap={10}
            borderWidth={1}
            borderColor={"$borderColorHover"}
            p={10}
            rounded={"$4"}
          >
            <Paragraph color={"$color08"}>Social</Paragraph>
            <YStack p={5} gap={10}>
              <XStack gap={15} items={"center"}>
                <Paragraph color={"$color08"}>ID:</Paragraph>
                <Text
                  flex={1}
                  shrink={1}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  onPress={() => {
                    copyToClipboard(userID);
                    ToastAndroid.show(
                      "ID de Usuario copiado",
                      ToastAndroid.SHORT,
                    );
                  }}
                >
                  {userID}
                </Text>
                <Button
                  icon={<ChevronDown size={25} />}
                  variant="outlined"
                  mx={"auto"}
                  color={"$color10"}
                  onPress={() => toggleUserIDQRIsVisible()}
                >
                  Ver QR
                </Button>
              </XStack>
              <YStack items={"center"}>
                {userID && userIDQRIsVisible && (
                  <Stack
                    transition={"ease-in"}
                    transitionDuration={"500"}
                    bg={"$white1"}
                    p={10}
                    rounded={"$4"}
                  >
                    <QRCode
                      value={userID}
                      size={150}
                      getRef={(c) => setUserIDQR(c)}
                    />
                  </Stack>
                )}
              </YStack>
              <Button
                onPress={() => {
                  //   toggleSecondSlidingBottomMenuIsVisible(true);
                  toggleQRIsVisible(true);
                }}
              >
                Conectar
              </Button>
            </YStack>
          </YStack> */}
          <YStack
            gap={10}
            borderWidth={1}
            borderColor={"$borderColorHover"}
            p={10}
            rounded={"$4"}
          >
            <Paragraph
              color={"$color08"}
              style={{ fontFamily: "DMSans_600SemiBold" }}
            >
              Ajustes
            </Paragraph>
            <XStack gap={20} items={"center"}>
              <Paragraph style={{ fontFamily: "DMSans_400Regular" }}>
                Auto-Scroll
              </Paragraph>
              <Switch
                bg={autoScroll ? "$colorFocus" : "$background"}
                checked={autoScroll}
                onCheckedChange={(c) => toggleAutoScroll(c)}
              >
                <Switch.Thumb animation={"quicker"} />
              </Switch>
            </XStack>
            <XStack gap={20} items={"center"}>
              <Paragraph style={{ fontFamily: "DMSans_400Regular" }}>
                Mensajes acumulados
              </Paragraph>
              <Switch
                bg={accumulatedMessages ? "$colorFocus" : "$background"}
                checked={accumulatedMessages}
                onCheckedChange={(c) => toggleAccumulatedMessages(c)}
              >
                <Switch.Thumb animation={"quicker"} />
              </Switch>
            </XStack>
          </YStack>

          <YStack
            gap={10}
            borderWidth={1}
            borderColor={"$borderColorHover"}
            p={10}
            rounded={"$4"}
          >
            <Paragraph
              color={"$color08"}
              style={{ fontFamily: "DMSans_600SemiBold" }}
            >
              Modelo de reconocimiento de voz
            </Paragraph>
            <RadioGroup
              aria-labelledby="Select model"
              value={speechRecognitionUsedModel}
              onValueChange={(model) =>
                changeSpeechRecognitionUsedModel(model as "expo" | "vosk")
              }
              name="modelForm"
            >
              <YStack>
                <XStack items={"center"} gap="$4">
                  <Label
                    size={"$3"}
                    color={
                      speechRecognitionUsedModel === "vosk"
                        ? "$color"
                        : "$color06"
                    }
                    style={{ fontFamily: "DMSans_400Regular" }}
                  >
                    Vosk
                  </Label>
                  <RadioGroup.Item size={"$4.5"} value="vosk">
                    <RadioGroup.Indicator />
                  </RadioGroup.Item>
                </XStack>
                <XStack items={"center"} gap="$4">
                  <Label
                    size={"$3"}
                    color={
                      speechRecognitionUsedModel === "expo"
                        ? "$color"
                        : "$color06"
                    }
                    style={{ fontFamily: "DMSans_400Regular" }}
                  >
                    Expo
                  </Label>
                  <RadioGroup.Item size={"$4.5"} value="expo">
                    <RadioGroup.Indicator />
                  </RadioGroup.Item>
                </XStack>
              </YStack>
            </RadioGroup>
          </YStack>
          {/* <Button
            mt={"auto"}
            icon={<LogIn size={25} />}
            self={"center"}
            variant="outlined"
            color={"$color10"}
          >
            Iniciar sesión
          </Button> */}
        </YStack>
      </SlidingBottomMenu>
    );
  },
);

PrimarySlidingMenu.displayName = "PrimarySlidingBottomMenu";
